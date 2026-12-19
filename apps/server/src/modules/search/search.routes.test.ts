import { Types, type PipelineStage } from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { signAccessToken } from "../auth/session.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { ProductType } from "../catalog/product-type.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { PopularSearch } from "./popular-search.model.js";
import { productPipeline, searchWords, storePipeline } from "./search.pipeline.js";

useTestDb();
const app = createApp();

// The in-memory database has no Atlas Search, so $search itself is answered here.
const ids: Record<string, Types.ObjectId> = {};
const isFuzzy = (pipeline: PipelineStage[]) => JSON.stringify(pipeline).includes('"fuzzy"');
function atlasFinds(asTyped: string[], withTypos: string[] = []) {
  const answer = (pipeline?: PipelineStage[]) =>
    Promise.resolve((isFuzzy(pipeline!) ? withTypos : asTyped).map((slug) => ({ _id: ids[slug] })));
  return vi.spyOn(Product, "aggregate").mockImplementation(answer as never);
}
const storesFound = (...slugs: string[]) =>
  vi
    .spyOn(Store, "aggregate")
    .mockImplementation((() => Promise.resolve(slugs.map((s) => ({ _id: ids[s] })))) as never);
afterEach(() => vi.restoreAllMocks());

beforeAll(async () => {
  const type = await ProductType.create({ name: "General", fields: [] });
  const category = async (slug: string, en: string, fa: string, parent?: Types.ObjectId) =>
    (ids[slug] = (
      await Category.create({ slug, name: { en, fa }, parent, productType: type._id })
    )._id);
  const electronics = await category("electronics", "Electronics", "الکترونیک");
  const phones = await category("phones", "Phones", "گوشی موبایل", electronics);
  await category("foldables", "Foldables", "گوشی تاشو", phones);
  await category("home", "Home and kitchen", "خانه");
  const brand = await Brand.create({ name: "Nova", slug: "nova" });
  ids.nova = brand._id;
  for (const slug of ["x11", "x12", "x13"]) {
    const { _id } = await Product.create({
      slug,
      title: { en: `Nova ${slug}`, fa: `نوا ${slug}` },
      brand: brand._id,
      category: phones,
      soldCount: Number(slug.slice(1)),
      status: "live",
      createdBy: new Types.ObjectId(),
    });
    ids[slug] = _id;
  }
  const hub = await Store.create({
    name: "Mobile Hub",
    rating: 4.6,
    owner: new Types.ObjectId(),
  });
  const variant = await Variant.create({ product: ids.x12, sku: "X12" });
  await Offer.create({
    store: hub._id,
    variant: variant._id,
    condition: "new",
    priceCents: 69900,
    stock: 3,
    handlingDays: 1,
  });
  ids.techhaus = (await Store.create({ name: "TechHaus", owner: new Types.ObjectId() }))._id;
});

describe("the search pipelines", () => {
  it("makes words with Latin digits from Persian and Arabic ones", () => {
    expect(searchWords("  نوا X۱۲، ٣٤ PRO-Max ")).toEqual(["نوا", "x12", "34", "pro", "max"]);
    expect(searchWords(" ،!")).toEqual([]);
  });

  it("looks in the title of every language, with the last word unfinished", () => {
    const [search, live] = productPipeline(["nova", "x1"], false, [], []) as [
      { $search: { index: string; compound: { should: object[]; minimumShouldMatch: number } } },
      object,
    ];
    const { should, minimumShouldMatch } = search.$search.compound;
    expect(minimumShouldMatch).toBe(1);
    expect(should).toHaveLength(8);
    expect(should.slice(2, 4)).toEqual([
      { text: { path: "title.fa", query: "nova x1", matchCriteria: "all" } },
      {
        compound: {
          must: [
            { text: { path: "title.fa", query: "nova", matchCriteria: "all" } },
            { autocomplete: { path: "title.fa", query: "x1" } },
          ],
        },
      },
    ]);
    expect(live).toEqual({ $match: { status: "live" } });
  });

  it("allows one typo a word when fuzzy, and adds the brands and categories found", () => {
    const brand = new Types.ObjectId();
    const [search] = productPipeline(["nova"], true, [brand], []) as [
      { $search: { compound: { should: object[] } } },
    ];
    const { should } = search.$search.compound;
    expect(should[0]).toMatchObject({ text: { fuzzy: { maxEdits: 1, prefixLength: 1 } } });
    expect(should.slice(8)).toEqual([
      { in: { path: "brand", value: [brand], score: { constant: { value: 0.1 } } } },
    ]);
  });

  it("looks for stores by name", () => {
    expect(storePipeline(["tech"], false)[0]).toMatchObject({
      $search: {
        compound: {
          should: [{ text: { path: "name" } }, { autocomplete: { path: "name", query: "tech" } }],
        },
      },
    });
  });
});

describe("GET /api/products?q=", () => {
  const search = async (query: string) => {
    const res = await request(app).get(`/api/products?${query}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.products.map((p: { slug: string }) => p.slug);
  };

  it("lists only what the search found, best match first, and still sorts and filters", async () => {
    atlasFinds(["x12", "x11"]);
    expect(await search("q=nova")).toEqual(["x12", "x11"]);
    expect(await search("q=nova&sort=newest")).toEqual(["x12", "x11"]);
    expect(await search("q=nova&brand=other")).toEqual([]);
    atlasFinds(["x11", "x12"]);
    expect(await search("q=nova")).toEqual(["x11", "x12"]);
  });

  it("allows typos only when nothing matches as typed", async () => {
    const spy = atlasFinds(["x11"], ["x12"]);
    expect(await search("q=nova")).toEqual(["x11"]);
    expect(spy).toHaveBeenCalledTimes(1);
    atlasFinds([], ["x12"]);
    expect(await search("q=nova x21")).toEqual(["x12"]);
  });

  it("gives the search the ids of a named brand, and of a category with those below it", async () => {
    const spy = atlasFinds(["x12"]);
    await search("q=nov");
    expect(JSON.stringify(spy.mock.lastCall)).toContain(String(ids.nova));
    await search(`q=${encodeURIComponent("گوشی موبایل")}`);
    const sent = JSON.stringify(spy.mock.lastCall);
    expect(sent).toContain(String(ids.phones));
    expect(sent).toContain(String(ids.foldables));
    expect(sent).not.toContain(String(ids.home));
  });

  it("finds nothing for only punctuation, and everything for an empty query", async () => {
    expect(await search("q=!!")).toEqual([]);
    expect(await search("q=")).toHaveLength(3);
  });
});

describe("GET /api/search/suggest", () => {
  const suggest = async (q: string, locale = "en") => {
    const res = await request(app).get(`/api/search/suggest?q=${q}`).set("Accept-Language", locale);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  };

  it("groups the products with the categories, brands and stores they are in", async () => {
    atlasFinds(["x12", "x11"]);
    storesFound();
    const body = await suggest("x1", "fa");
    expect(body.total).toBe(2);
    expect(body.products.map((p: { title: string }) => p.title)).toEqual(["نوا x12", "نوا x11"]);
    // Not Electronics, which is above their category.
    expect(body.categories).toEqual([{ slug: "phones", name: "گوشی موبایل", count: 2 }]);
    expect(body.brands).toEqual([{ slug: "nova", name: "Nova", count: 2 }]);
    expect(body.stores).toEqual([
      { slug: "mobile-hub", name: "Mobile Hub", rating: 4.6, count: 1 },
    ]);
  });

  it("puts matching names first, also without products", async () => {
    atlasFinds(["x12"]);
    storesFound("techhaus");
    const body = await suggest("fold");
    expect(body.categories).toEqual([
      { slug: "foldables", name: "Foldables", count: 0 },
      { slug: "phones", name: "Phones", count: 1 },
    ]);
    expect(body.stores.map((s: { slug: string; count: number }) => [s.slug, s.count])).toEqual([
      ["techhaus", 0],
      ["mobile-hub", 1],
    ]);
  });

  it("counts the products below a category that is named", async () => {
    atlasFinds(["x12"]);
    storesFound();
    expect((await suggest("electr")).categories).toEqual([
      { slug: "electronics", name: "Electronics", count: 1 },
      { slug: "phones", name: "Phones", count: 1 },
    ]);
  });

  it("needs a query", async () => {
    expect((await request(app).get("/api/search/suggest?q=")).status).toBe(400);
  });
});

describe("GET /api/search/did-you-mean", () => {
  const suggestions = async () =>
    (await request(app).get("/api/search/did-you-mean?q=nova x21")).body.suggestions;

  it("gives the two closest titles for a typo, and none otherwise", async () => {
    atlasFinds([], ["x12", "x11", "x13"]);
    expect(await suggestions()).toEqual(["Nova x12", "Nova x11"]);
    atlasFinds(["x11"]);
    expect(await suggestions()).toEqual([]);
    atlasFinds([]);
    expect(await suggestions()).toEqual([]);
  });
});

describe("/api/search/history", () => {
  const remember = (q: string, cookie = "") =>
    request(app).post("/api/search/history").set("Cookie", cookie).send({ q });
  const history = async (cookie = "", locale = "en") =>
    (
      await request(app)
        .get("/api/search/history")
        .set("Cookie", cookie)
        .set("Accept-Language", locale)
    ).body;

  it("keeps a user's last 10 searches, newest first without repeats, and clears them", async () => {
    atlasFinds([]);
    const user = await User.create({ name: "Sara", email: "sara@example.com" });
    const cookie = `access_token=${signAccessToken(user.id)}`;
    for (let n = 1; n <= 12; n++) expect((await remember(`search ${n}`, cookie)).status).toBe(204);
    await remember("search 5", cookie);
    expect((await history(cookie)).recent).toEqual(
      [5, 12, 11, 10, 9, 8, 7, 6, 4, 3].map((n) => `search ${n}`),
    );

    const forget = (path: string) => request(app).delete(path).set("Cookie", cookie);
    expect((await forget("/api/search/history?q=search%2012")).status).toBe(204);
    expect((await history(cookie)).recent).toEqual(
      [5, 11, 10, 9, 8, 7, 6, 4, 3].map((n) => `search ${n}`),
    );
    expect((await forget("/api/search/history?q=")).status).toBe(400);
    expect((await forget("/api/search/history")).status).toBe(204);
    expect((await history(cookie)).recent).toEqual([]);
  });

  it("counts a popular search per language, only when the catalog has its words", async () => {
    await PopularSearch.deleteMany({});
    atlasFinds(["x12"]);
    await remember("Nova X11");
    await remember("Nova X12");
    await remember("nova  x۱۲");
    atlasFinds([], ["x12"]);
    await remember("something rude");
    expect(await history()).toEqual({ recent: [], popular: ["nova x12", "nova x11"] });
    expect((await history("", "fa")).popular).toEqual([]);
  });

  it("refuses clearing when signed out, and an empty search", async () => {
    expect((await request(app).delete("/api/search/history")).status).toBe(401);
    expect((await remember(" ")).status).toBe(400);
  });

  it("is in the OpenAPI spec", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    for (const path of ["suggest", "did-you-mean", "history"]) {
      expect(body.paths).toHaveProperty([`/api/search/${path}`, "get"]);
    }
  });
});
