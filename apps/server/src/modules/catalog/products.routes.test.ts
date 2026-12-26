import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { Product } from "./product.model.js";
import { ProductType } from "./product-type.model.js";
import { Variant } from "./variant.model.js";

useTestDb();
const app = createApp();

const list = async (query = "", locale = "en") => {
  const res = await request(app).get(`/api/products?${query}`).set("Accept-Language", locale);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
const slugs = async (query = ""): Promise<string[]> =>
  (await list(query)).products.map((p: { slug: string }) => p.slug);
const countsOf = (options: { value: string; count: number }[]) =>
  Object.fromEntries(options.map((o) => [o.value, o.count]));

type Ref = { _id: Types.ObjectId };

beforeAll(async () => {
  const choice = (key: string, fa?: string) => ({ key, label: { en: key, fa } });
  const colour = {
    key: "colour",
    label: { en: "Colour", fa: "رنگ" },
    kind: "choice" as const,
    choices: [choice("black", "مشکی"), choice("red")],
    filter: true,
    axis: true,
  };
  const phone = await ProductType.create({
    name: "Phone",
    fields: [
      {
        key: "storage",
        label: { en: "Storage" },
        kind: "choice",
        choices: [choice("128gb"), choice("256gb")],
        filter: true,
        axis: true,
      },
      colour,
      { key: "battery", label: { en: "Battery" }, kind: "number", unit: "mAh", filter: true },
      { key: "body", label: { en: "Body" }, kind: "text", filter: true, translated: true },
      { key: "chip", label: { en: "Chip" }, kind: "text" },
      { key: "old", label: { en: "Old" }, kind: "text", filter: true, removed: true },
    ],
  });
  const general = await ProductType.create({ name: "General", fields: [colour] });

  const category = (slug: string, type: Ref, parent?: Types.ObjectId) =>
    Category.create({ name: { en: slug }, slug, parent, productType: type._id });
  const electronics = await category("electronics", general);
  const phones = await category("phones", phone, electronics._id);
  const foldables = await category("foldables", phone, phones._id);
  const bags = await category("bags", general);

  const nova = await Brand.create({ name: "Nova", slug: "nova" });
  const orra = await Brand.create({ name: "Orra", slug: "orra" });
  const store = (name: string, rating: number) =>
    Store.create({ name, rating, owner: new Types.ObjectId() });
  const alpha = await store("Alpha", 4.8);
  const beta = await store("Beta", 4.2);

  const createdBy = new Types.ObjectId();
  let day = 0;
  const product = async (
    slug: string,
    category: Ref,
    brand: Ref,
    [rating, ratingCount, soldCount, viewCount]: [number, number, number, number],
    values: object,
    offers: [store: Ref, axes: Record<string, string>, priceCents: number, extra?: object][],
    status: "live" | "pending" = "live",
  ) => {
    const { _id } = await Product.create({
      title: { en: slug, fa: `fa ${slug}` },
      slug,
      category: category._id,
      brand: brand._id,
      images: [`${slug}-1.jpg`, `${slug}-2.jpg`],
      values,
      rating,
      ratingCount,
      soldCount,
      viewCount,
      status,
      createdBy,
      createdAt: new Date(Date.UTC(2026, 0, ++day)),
    });
    for (const [seller, axes, priceCents, extra] of offers) {
      const sku = [slug, ...Object.values(axes)].join("-");
      const variant =
        (await Variant.findOne({ sku })) ?? (await Variant.create({ product: _id, axes, sku }));
      await new Offer({
        store: seller._id,
        variant: variant._id,
        condition: "new",
        priceCents,
        stock: 5,
        handlingDays: 1,
        ...extra,
      }).save();
    }
  };

  const body = { en: "Metal", fa: "فلز" };
  const used = (grade: string) => ({ condition: "used", grade });
  await product("x1", phones, nova, [4.7, 100, 50, 10], { battery: 4700, body, chip: "N4" }, [
    [beta, { storage: "128gb", colour: "black" }, 50000],
    [alpha, { storage: "128gb", colour: "black" }, 50000, { compareAtCents: 60000 }],
    [beta, { storage: "128gb", colour: "black" }, 30000, used("good")],
    [alpha, { storage: "256gb", colour: "red" }, 70000, { stock: 0 }],
    [alpha, { storage: "128gb", colour: "red" }, 100, { paused: true }],
  ]);
  await product("x2", phones, orra, [4.7, 200, 40, 40], { battery: 4000, body }, [
    [beta, { storage: "256gb", colour: "black" }, 40000],
  ]);
  await product("fold", foldables, nova, [3.9, 10, 30, 30], { battery: 4400 }, [
    [alpha, { storage: "256gb", colour: "red" }, 90000, used("like_new")],
  ]);
  await product("bag", bags, orra, [2.5, 5, 20, 20], {}, [
    [beta, { colour: "red" }, 9000, { stock: 0, compareAtCents: 10000 }],
  ]);
  await product("no-offers", bags, orra, [0, 0, 10, 0], {}, []);
  await product("waiting", phones, nova, [5, 900, 900, 900], {}, [[alpha, {}, 100]], "pending");
});

describe("GET /api/products", () => {
  it("returns cards with the best offer: new first, then price, then the store's rating", async () => {
    const body = await list();
    expect(body).toMatchObject({ total: 5, page: 1, pageSize: 12 });
    expect(body.products[0]).toEqual({
      slug: "x1",
      title: "x1",
      brand: "Nova",
      image: "x1-1.jpg",
      rating: 4.7,
      ratingCount: 100,
      offer: {
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        priceCents: 50000,
        compareAtCents: 60000,
        condition: "new",
        inStock: true,
        stock: 5,
        store: "Alpha",
      },
      usedFromCents: 30000,
      newFromCents: 50000,
      sellerCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(body.products[3].offer.inStock).toBe(false);
    expect(body.products[4]).not.toHaveProperty("offer");
  });

  it.each([
    ["relevance", ["x1", "x2", "fold", "bag", "no-offers"]],
    ["newest", ["no-offers", "bag", "fold", "x2", "x1"]],
    ["best_selling", ["x1", "x2", "fold", "bag", "no-offers"]],
    ["most_viewed", ["x2", "fold", "bag", "x1", "no-offers"]],
    ["price_asc", ["bag", "x2", "x1", "fold", "no-offers"]],
    ["price_desc", ["fold", "x1", "x2", "bag", "no-offers"]],
    ["top_rated", ["x2", "x1", "fold", "bag", "no-offers"]],
  ])("sorts by %s", async (sort, expected) => {
    expect(await slugs(`sort=${sort}`)).toEqual(expected);
  });

  it.each([
    ["category=phones", ["fold", "x1", "x2"]],
    ["category=unknown", []],
    ["brand=nova", ["fold", "x1"]],
    ["brand=nova&brand=orra&category=phones", ["fold", "x1", "x2"]],
    ["store=alpha", ["fold", "x1"]],
    ["condition=new", ["bag", "x1", "x2"]],
    ["condition=used", ["fold", "x1"]],
    ["condition=good", ["x1"]],
    ["condition=new&condition=like_new", ["bag", "fold", "x1", "x2"]],
    ["minPriceCents=40000&maxPriceCents=50000", ["x1", "x2"]],
    ["maxPriceCents=9000", ["bag"]],
    ["rating=4", ["x1", "x2"]],
    ["inStock=true", ["fold", "x1", "x2"]],
    ["discount=true", ["bag", "x1"]],
    ["field=colour:red", ["bag", "fold", "x1"]],
    ["category=phones&field=storage:256gb", ["fold", "x1", "x2"]],
    ["category=phones&field=storage:128gb&field=storage:256gb&field=colour:black", ["x1", "x2"]],
    ["category=phones&field=battery:4400-4700", ["fold", "x1"]],
    ["category=phones&field=battery:-4000", ["x2"]],
    ["category=phones&field=body:Metal", ["x1", "x2"]],
    // Ignored: a field with the switch off, a removed one, and one of another type.
    ["category=phones&field=chip:none&field=old:none", ["fold", "x1", "x2"]],
    ["category=bags&field=storage:256gb", ["bag", "no-offers"]],
  ])("filters by %s", async (query, expected) => {
    expect((await slugs(query)).sort()).toEqual(expected);
  });

  it("needs one offer to pass every offer filter", async () => {
    // x1 comes in red and has stock, but its red offer is sold out.
    expect(await slugs("field=colour:red&inStock=true")).toEqual(["fold"]);
    const [card] = (await list("condition=used&brand=nova")).products;
    expect(card).toMatchObject({
      slug: "x1",
      offer: { priceCents: 30000, condition: "used", grade: "good" },
      newFromCents: 50000,
    });
  });

  it("counts every filter with the other filters on", async () => {
    const { filters } = await list("category=phones&brand=nova");
    expect(countsOf(filters.category)).toEqual({ electronics: 2, phones: 2, foldables: 1 });
    expect(countsOf(filters.brand)).toEqual({ nova: 2, orra: 1 });
    expect(countsOf(filters.store)).toEqual({ alpha: 2, beta: 1 });
    expect(countsOf(filters.condition)).toEqual({ new: 1, used: 2, like_new: 1, good: 1, fair: 0 });
    expect(countsOf(filters.rating)).toEqual({ 4: 1, 3: 2, 2: 2, 1: 2 });
    expect(filters).toMatchObject({ inStock: 2, discount: 1, price: { min: 30000, max: 90000 } });
    expect(filters.fields.map((f: { key: string }) => f.key)).toEqual([
      "storage",
      "colour",
      "battery",
      "body",
    ]);
    expect(countsOf(filters.fields[0].options)).toEqual({ "128gb": 1, "256gb": 2 });
    expect(filters.fields[2]).toEqual({
      key: "battery",
      label: "Battery",
      kind: "number",
      unit: "mAh",
      range: { min: 4400, max: 4700 },
    });
  });

  it("keeps a picked choice that shows nothing, so it can be unpicked", async () => {
    const { filters, total } = await list("category=bags&brand=nova");
    expect(total).toBe(0);
    expect(countsOf(filters.brand)).toEqual({ orra: 2, nova: 0 });
    expect(filters).not.toHaveProperty("price");
  });

  it("answers in the page's language, with the same values", async () => {
    const { products, filters } = await list("category=phones", "fa");
    expect(products[0].title).toBe("fa x1");
    expect(filters.fields[1]).toMatchObject({
      label: "رنگ",
      options: [{ value: "black", label: "مشکی" }, { value: "red" }],
    });
    expect(filters.fields[3].options).toEqual([{ value: "Metal", label: "فلز", count: 2 }]);
  });

  it("refuses a filter that is not valid", async () => {
    const res = await request(app).get(
      "/api/products?page=0&sort=x&rating=9&field=storage&condition=broken&minPriceCents=1.5",
    );
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual([
      "query.condition.0",
      "query.field.0",
      "query.minPriceCents",
      "query.page",
      "query.rating",
      "query.sort",
    ]);
  });

  it("is in the OpenAPI spec", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    expect(body.paths).toHaveProperty(["/api/products", "get"]);
  });

  // Last, because it adds products.
  it("splits the list into pages of 12 without repeats", async () => {
    const { brand, category, createdBy } = await Product.findOne({ slug: "no-offers" }).orFail();
    await Product.insertMany(
      Array.from({ length: 10 }, (_, i) => ({
        title: { en: `same ${i}` },
        slug: `same-${i}`,
        status: "live",
        brand,
        category,
        createdBy,
      })),
    );
    const first = await slugs("page=1");
    const second = await slugs("page=2");
    expect([first.length, second.length]).toEqual([12, 3]);
    expect(new Set([...first, ...second]).size).toBe(15);
    expect(await list("page=3")).toMatchObject({ products: [], total: 15, page: 3 });
  });
});
