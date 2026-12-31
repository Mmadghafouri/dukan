import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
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

const get = (slug: string, locale = "en") =>
  request(app).get(`/api/products/${slug}`).set("Accept-Language", locale);
const open = async (slug = "x1", locale = "en") => {
  const res = await get(slug, locale);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};

type Ref = { _id: Types.ObjectId };
let stores: Record<"high" | "low" | "fast", Ref>;
let black: Ref;
let red: Ref;
let addProduct: (slug: string, category: Ref, extra?: object) => Promise<Ref>;

const addOffer = (store: keyof typeof stores, priceCents: number, extra: object = {}) =>
  new Offer({
    store: stores[store]._id,
    variant: black._id,
    condition: "new",
    priceCents,
    stock: 5,
    handlingDays: 3,
    ...extra,
  }).save();

type OfferBody = { priceCents: number; best: boolean; store: { slug: string } };
const summary = (offers: OfferBody[]) =>
  offers.map((o) => [o.store.slug, o.priceCents, ...(o.best ? ["best"] : [])]);
const blackOffers = async () => {
  const { variants } = await open();
  return { new: summary(variants[0].new), used: summary(variants[0].used) };
};

let typeId = "";

beforeAll(async () => {
  const type = await ProductType.create({
    name: "Phone",
    fields: [
      {
        key: "colour",
        label: { en: "Colour", fa: "رنگ" },
        kind: "choice",
        choices: [
          { key: "red", label: { en: "Red" } },
          { key: "black", label: { en: "Black", fa: "مشکی" } },
          { key: "gold", label: { en: "Gold" } },
        ],
        axis: true,
      },
      {
        key: "sim",
        label: { en: "SIM" },
        kind: "choice",
        choices: [{ key: "dual", label: { en: "Dual", fa: "دو" } }],
      },
      { key: "battery", label: { en: "Battery" }, kind: "number", unit: "mAh" },
      { key: "chip", label: { en: "Chip" }, kind: "text" },
      { key: "body", label: { en: "Body" }, kind: "text", translated: true },
      { key: "weight", label: { en: "Weight" }, kind: "number" },
      { key: "old", label: { en: "Old" }, kind: "text", removed: true },
    ],
  });
  typeId = String(type._id);
  const category = (slug: string, parent?: Types.ObjectId) =>
    Category.create({ name: { en: slug, fa: `fa ${slug}` }, slug, parent, productType: type._id });
  const electronics = await category("electronics");
  const phones = await category("phones", electronics._id);
  const audio = await category("audio", electronics._id);
  const brand = await Brand.create({ name: "Nova", slug: "apple" });
  const store = (name: string, rating: number) =>
    Store.create({ name, rating, happyPercent: 90, owner: new Types.ObjectId() });
  stores = {
    high: await store("High", 4.8),
    low: await store("Low", 4.2),
    fast: await store("Fast", 4.8),
  };

  addProduct = (slug, { _id }, extra) =>
    Product.create({
      title: { en: slug, fa: `fa ${slug}` },
      slug,
      brand: brand._id,
      category: _id,
      status: "live",
      createdBy: new Types.ObjectId(),
      ...extra,
    });
  const x1 = await addProduct("x1", phones, {
    description: { en: "A phone", fa: "یک گوشی" },
    images: ["a.jpg", "b.jpg"],
    values: {
      body: { en: "Metal", fa: "فلز" },
      chip: "N4",
      battery: 4700,
      sim: "dual",
      old: "hidden",
    },
    rating: 4.7,
    ratingCount: 10,
    soldCount: 50,
  });
  black = await Variant.create({ product: x1._id, axes: { colour: "black" }, sku: "black" });
  red = await Variant.create({ product: x1._id, axes: { colour: "red" }, sku: "red" });
  await addProduct("waiting", phones, { status: "pending" });

  // One phone and six headphones to be similar to x1, and one that nobody has in stock.
  const others: [string, Ref, number, number][] = [
    ["x2", phones, 1, 5],
    ["sold-out", phones, 90, 0],
    ...[1, 2, 3, 4, 5, 6].map((n): [string, Ref, number, number] => [`h${n}`, audio, n * 10, 5]),
  ];
  for (const [slug, inCategory, soldCount, stock] of others) {
    const product = await addProduct(slug, inCategory, { soldCount });
    const variant = await Variant.create({ product: product._id, sku: slug });
    await addOffer("high", 1000, { variant: variant._id, stock });
  }
});

beforeEach(() => Offer.deleteMany({ variant: { $in: [black._id, red._id] } }));

describe("GET /api/products/:slug", () => {
  it("returns the product with its axes, and its specs in the order of the type", async () => {
    expect(await open()).toMatchObject({
      slug: "x1",
      title: "x1",
      description: "A phone",
      images: ["a.jpg", "b.jpg"],
      brand: { slug: "apple", name: "Nova" },
      categories: [
        { slug: "electronics", name: "electronics" },
        { slug: "phones", name: "phones" },
      ],
      productType: typeId,
      rating: 4.7,
      ratingCount: 10,
      soldCount: 50,
      axes: [
        {
          key: "colour",
          label: "Colour",
          options: [
            { value: "red", label: "Red" },
            { value: "black", label: "Black" },
          ],
        },
      ],
      variants: [{ axes: { colour: "black" } }, { axes: { colour: "red" } }],
    });
    expect((await open()).specs).toEqual([
      { key: "sim", label: "SIM", value: "Dual" },
      { key: "battery", label: "Battery", value: 4700, unit: "mAh" },
      { key: "chip", label: "Chip", value: "N4" },
      { key: "body", label: "Body", value: "Metal" },
    ]);
  });

  it("splits new from used, cheapest first, with the best of each marked", async () => {
    await addOffer("high", 900);
    await addOffer("low", 800);
    await addOffer("fast", 100, { paused: true });
    await addOffer("high", 600, { condition: "used", grade: "good" });
    await addOffer("low", 500, { condition: "used", grade: "fair" });
    await addOffer("low", 50, { variant: red._id });
    expect(await blackOffers()).toEqual({
      new: [
        ["low", 800, "best"],
        ["high", 900],
      ],
      used: [
        ["low", 500, "best"],
        ["high", 600],
      ],
    });
  });

  it("breaks a price tie by the store's rating, then by the handling time", async () => {
    await addOffer("low", 800, { handlingDays: 1 });
    await addOffer("high", 800);
    await addOffer("fast", 800, { handlingDays: 2 });
    expect((await blackOffers()).new).toEqual([
      ["fast", 800, "best"],
      ["high", 800],
      ["low", 800],
    ]);
  });

  it("puts sold-out offers last, and has no best offer when nothing is in stock", async () => {
    await addOffer("high", 700, { stock: 0 });
    const inStock = await addOffer("low", 900);
    expect((await blackOffers()).new).toEqual([
      ["low", 900, "best"],
      ["high", 700],
    ]);
    await Offer.updateOne({ _id: inStock._id }, { stock: 0 });
    expect(await blackOffers()).toEqual({
      new: [
        ["high", 700],
        ["low", 900],
      ],
      used: [],
    });
  });

  it("gives a used offer its own photos, grade and note", async () => {
    await addOffer("high", 900, { compareAtCents: 1000, warrantyMonths: 12 });
    const { _id } = await addOffer("low", 500, {
      condition: "used",
      grade: "good",
      photos: ["mine.jpg"],
      note: { en: "Light marks", fa: "خط جزئی" },
    });
    const [variant] = (await open("x1", "fa")).variants;
    expect(variant.used).toEqual([
      {
        id: String(_id),
        best: true,
        grade: "good",
        priceCents: 500,
        stock: 5,
        handlingDays: 3,
        warrantyMonths: 0,
        photos: ["mine.jpg"],
        note: "خط جزئی",
        store: { slug: "low", name: "Low", rating: 4.2, happyPercent: 90 },
      },
    ]);
    expect(variant.new[0]).toMatchObject({ photos: [], compareAtCents: 1000, warrantyMonths: 12 });
    expect(variant.new[0]).not.toHaveProperty("grade");
  });

  it("answers in the page's language", async () => {
    const body = await open("x1", "fa");
    expect(body).toMatchObject({ title: "fa x1", description: "یک گوشی" });
    expect(body.categories[1].name).toBe("fa phones");
    expect(body.axes[0]).toMatchObject({ label: "رنگ", options: [{}, { label: "مشکی" }] });
    expect(body.specs.map((s: { value: unknown }) => s.value)).toEqual(["دو", 4700, "N4", "فلز"]);
  });

  it("lists five similar products in stock, its own category first", async () => {
    await addOffer("high", 900);
    const { similar } = await open();
    expect(similar.map((p: { slug: string }) => p.slug)).toEqual(["x2", "h6", "h5", "h4", "h3"]);
    expect(similar[0].offer).toMatchObject({ priceCents: 1000, inStock: true });
  });

  it("gives a variant its own picture, when it has one", async () => {
    await Variant.updateOne({ _id: black._id }, { image: "black.jpg" });
    const { variants } = await open();
    expect(variants.map((v: { image?: string }) => v.image)).toEqual(["black.jpg", undefined]);
  });

  it("counts every call as a view, without touching updatedAt", async () => {
    const before = await Product.findOne({ slug: "x1" }).orFail();
    await open();
    await open();
    const after = await Product.findOne({ slug: "x1" }).orFail();
    expect(after.viewCount).toBe(before.viewCount + 2);
    expect(after.updatedAt).toEqual(before.updatedAt);
  });

  it("answers 404 for an unknown product and one that is not live", async () => {
    for (const slug of ["nope", "waiting"]) {
      const res = await get(slug);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("not_found");
    }
    expect((await Product.findOne({ slug: "waiting" }).orFail()).viewCount).toBe(0);
  });

  it("is in the OpenAPI spec", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    expect(body.paths).toHaveProperty(["/api/products/{slug}", "get"]);
  });
});
