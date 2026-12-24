import { beforeAll, describe, expect, it } from "vitest";
import { Brand } from "../modules/catalog/brand.model.js";
import { Category } from "../modules/catalog/category.model.js";
import { Product } from "../modules/catalog/product.model.js";
import { ProductType, type ProductTypeDoc } from "../modules/catalog/product-type.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { LOCALES } from "../modules/users/user.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";
import { seedCatalog } from "./catalog.js";

useTestDb();

const counts = async () => ({
  stores: await Store.countDocuments(),
  types: await ProductType.countDocuments(),
  categories: await Category.countDocuments(),
  brands: await Brand.countDocuments(),
  products: await Product.countDocuments(),
  variants: await Variant.countDocuments(),
  offers: await Offer.countDocuments(),
});

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
});

/** One variant's offers, cheapest first: store, grade, price, stock, handling days, warranty. */
async function offers(sku: string, condition: "new" | "used") {
  const variant = await Variant.findOne({ sku }).orFail();
  const found = await Offer.find({ variant: variant._id, condition })
    .sort({ priceCents: 1 })
    .populate<{ store: { name: string } }>("store");
  return found.map((o) => [
    o.store.name,
    o.grade,
    o.priceCents,
    o.stock,
    o.handlingDays,
    o.warrantyMonths,
  ]);
}

describe("seedCatalog", () => {
  it("leaves no duplicates when run twice, and puts a changed offer back", async () => {
    const before = await counts();
    const offer = await Offer.findOne({ priceCents: 89900, stock: 4 }).orFail();
    await Offer.updateOne({ _id: offer._id }, { priceCents: 100, stock: 0, paused: true });
    const { createdAt } = await Product.findOne({ slug: "iphone-16-pro" }).orFail();

    await seedCatalog();

    expect(await counts()).toEqual(before);
    expect(await Offer.findById(offer._id)).toMatchObject({
      priceCents: 89900,
      compareAtCents: 99900,
      stock: 4,
      paused: false,
    });
    const again = await Product.findOne({ slug: "iphone-16-pro" }).orFail();
    expect(again.createdAt).toEqual(createdAt);
  }, 60_000); // Seeds 190 products a second time.

  it("matches the Product page frame for the iPhone 16 Pro", async () => {
    const phone = await Product.findOne({ slug: "iphone-16-pro" }).orFail();
    expect(phone).toMatchObject({ rating: 4.7, ratingCount: 2148, soldCount: 12000 });
    const sku = "IPHONE-16-PRO-256GB-GRAPHITE";
    expect(await offers(sku, "new")).toEqual([
      ["TechHaus", undefined, 89900, 4, 1, 12],
      ["Dukan", undefined, 90900, 10, 1, 12],
      ["Mobile Hub", undefined, 91900, 10, 1, 12],
    ]);
    expect(await offers(sku, "used")).toEqual([
      ["SecondLife", "good", 64000, 1, 2, 6],
      ["Mobile Hub", "fair", 65500, 1, 1, 6],
      ["Dukan", "like_new", 72000, 1, 1, 6],
    ]);

    // "New · from $899": no variant has a cheaper new offer in stock.
    const variant = { $in: await Variant.find({ product: phone._id }).distinct("_id") };
    const cheapest = await Offer.findOne({ variant, condition: "new", stock: { $gt: 0 } }).sort({
      priceCents: 1,
    });
    expect(cheapest?.priceCents).toBe(89900);
  });

  it("has the five stores, with Dukan as the one without an owner", async () => {
    const stores = await Store.find().sort({ name: 1 });
    expect(stores.map((s) => [s.slug, s.rating, s.happyPercent, !!s.owner])).toEqual([
      ["dukan", 4.9, 98, false],
      ["karimi-tech", 4.8, 96, true],
      ["mobile-hub", 4.6, 94, true],
      ["secondlife", 4.4, 91, true],
      ["techhaus", 4.8, 96, true],
    ]);
  });

  it("has the headphones and the bulb of the Cart frame", async () => {
    const headphones = await offers("MARSHALL-MONITOR-III-A-N-C-SAND", "used");
    expect(headphones[0]?.slice(0, 4)).toEqual(["SecondLife", "good", 15400, 1]);
    const bulb = await offers("XIAOMI-SMART-LED-BULB-2-PACK", "new");
    expect(bulb[0]?.slice(0, 4)).toEqual(["Mobile Hub", undefined, 3900, 12]);
  });

  it("has four product types, five departments and no empty category", async () => {
    const types = await ProductType.find();
    expect(Object.fromEntries(types.map((type) => [type.name, type.fields.length]))).toEqual({
      Phone: 10,
      Laptop: 8,
      Audio: 6,
      General: 5,
    });
    const categories = await Category.find();
    expect(categories.filter((c) => !c.parent)).toHaveLength(5);
    const filled = new Set([
      ...categories.map((c) => String(c.parent)),
      ...(await Product.distinct("category")).map(String),
    ]);
    expect(categories.filter((c) => !filled.has(String(c._id))).map((c) => c.slug)).toEqual([]);
  });

  it("gives every product values that fit its type, in all four languages", async () => {
    const problems: string[] = [];
    const products = await Product.find().populate<{ category: { productType: ProductTypeDoc } }>({
      path: "category",
      populate: "productType",
    });
    const translated = (text: unknown) =>
      LOCALES.every((locale) => (text as Record<string, string>)[locale]);

    for (const product of products) {
      const { fields } = product.category.productType;
      const values = product.values as Record<string, unknown>;
      const axes = (await Variant.find({ product: product._id })).map(
        (v) => v.axes as Record<string, unknown>,
      );
      const check = (ok: boolean, problem: string) => {
        if (!ok) problems.push(`${product.slug}: ${problem}`);
      };

      check(translated(product.title) && translated(product.description), "missing language");
      for (const key of [values, ...axes].flatMap(Object.keys)) {
        check(
          fields.some((f) => f.key === key),
          `unknown field ${key}`,
        );
      }
      for (const { key, kind, choices, required, ...field } of fields.map((f) => f.toObject())) {
        for (const value of field.axis ? axes.map((a) => a[key]) : [values[key]]) {
          if (value === undefined) check(!required, `${key} is required`);
          else if (kind === "number") check(typeof value === "number", `${key} is not a number`);
          else if (kind === "choice")
            check(!!choices?.some((c) => c.key === value), `${key} has no choice ${String(value)}`);
          else if (field.translated) check(translated(value), `${key} is not translated`);
          else check(typeof value === "string", `${key} is not text`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
