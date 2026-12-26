import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Package, type PackageStatus } from "../orders/order.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { Product } from "./product.model.js";
import { ProductType } from "./product-type.model.js";
import { Variant } from "./variant.model.js";

// The filters behind the header links (4.28): Deals, Best sellers and New arrivals.
useTestDb();
const app = createApp();

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

type Card = {
  slug: string;
  offer?: { claimedPercent?: number };
  sales?: { units: number; rank?: number; change: number | null };
};
const list = async (query: string) => {
  const res = await request(app).get(`/api/products?${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as { products: Card[]; filters: Record<string, unknown> };
};
const slugs = async (query: string) => (await list(query)).products.map((p) => p.slug);
const countsOf = (options: unknown) =>
  Object.fromEntries(
    (options as { value: string; count: number }[]).map((o) => [o.value, o.count]),
  );

const offers: Record<string, Types.ObjectId> = {};

beforeAll(async () => {
  const type = await ProductType.create({ name: "General", fields: [] });
  const category = await Category.create({
    name: { en: "Phones" },
    slug: "phones",
    productType: type._id,
  });
  const brand = await Brand.create({ name: "Nova", slug: "nova" });
  const store = await Store.create({ name: "Alpha", rating: 4.8, owner: new Types.ObjectId() });

  // In id order, so equal sales keep this order
  const product = async (
    slug: string,
    createdDaysAgo: number,
    priceCents: number,
    compareAtCents?: number,
    stock = 5,
  ) => {
    const { _id } = await Product.create({
      title: { en: slug },
      slug,
      category: category._id,
      brand: brand._id,
      status: "live",
      soldCount: 1,
      createdBy: new Types.ObjectId(),
      createdAt: ago(createdDaysAgo),
    });
    const variant = await Variant.create({ product: _id, axes: {}, sku: slug });
    const offer = await new Offer({
      store: store._id,
      variant: variant._id,
      condition: "new",
      priceCents,
      compareAtCents,
      stock,
      handlingDays: 1,
    }).save();
    offers[slug] = offer._id;
  };
  await product("deal50", 40, 5000, 10000, 6); // 50% off
  await product("deal25", 3, 7500, 10000); // 25% off
  await product("deal10", 0.5, 9000, 10000); // 10% off
  await product("plain", 20, 20000);
  await product("old", 200, 30000);

  const sold = (
    slug: string,
    quantity: number,
    daysAgo: number,
    status: PackageStatus = "delivered",
  ) =>
    Package.create({
      order: new Types.ObjectId(),
      user: new Types.ObjectId(),
      store: store._id,
      items: [{ offer: offers[slug], productSlug: slug, priceCents: 100, quantity }],
      itemsTotalCents: 100 * quantity,
      shippingCents: 0,
      discountShareCents: 0,
      commissionPercent: 5,
      commissionCents: 5,
      status,
      createdAt: ago(daysAgo),
    });
  await sold("plain", 5, 2);
  await sold("deal25", 3, 1);
  await sold("deal50", 2, 3);
  await sold("deal50", 4, 10); // the week before
  await sold("old", 6, 20);
  await sold("deal10", 10, 1, "cancelled"); // does not count
  await sold("plain", 9, 1, "returned"); // does not count
});

describe("GET /api/products, header-link filters", () => {
  it("lists deals with at least a given discount, with counts for each step", async () => {
    expect(await slugs("minDiscount=20")).toEqual(["deal50", "deal25"]);
    expect(await slugs("minDiscount=10")).toEqual(["deal50", "deal25", "deal10"]);
    expect(await slugs("minDiscount=25")).toEqual(["deal50", "deal25"]);
    const { filters } = await list("discount=true");
    expect(countsOf(filters.minDiscount)).toEqual({ "10": 3, "20": 2, "25": 2 });
  });

  it("gives deals a claimed bar: units sold this week ÷ (those + stock)", async () => {
    const { products } = await list("discount=true");
    const claimed = Object.fromEntries(products.map((p) => [p.slug, p.offer?.claimedPercent]));
    // deal50: 2 sold, 6 left; deal25: 3 sold, 5 left; deal10: its sale was cancelled
    expect(claimed).toEqual({ deal50: 25, deal25: 38, deal10: 0 });
    // Not on lists that are not about deals
    const plain = await list("");
    expect(plain.products.every((p) => p.offer?.claimedPercent === undefined)).toBe(true);
  });

  it("lists products added in the last 1, 7 or 30 days", async () => {
    expect(await slugs("addedWithin=1&sort=newest")).toEqual(["deal10"]);
    expect(await slugs("addedWithin=7&sort=newest")).toEqual(["deal10", "deal25"]);
    expect(await slugs("addedWithin=30&sort=newest")).toEqual(["deal10", "deal25", "plain"]);
    const { filters } = await list("addedWithin=7");
    expect(countsOf(filters.addedWithin)).toEqual({ "1": 1, "7": 2, "30": 3 });
  });

  it("ranks best sellers by units sold in the window, with their move since the window before", async () => {
    const week = await list("soldWithin=7&sort=best_selling");
    expect(week.products.map((p) => [p.slug, p.sales])).toEqual([
      ["plain", { units: 5, rank: 1, change: null }],
      ["deal25", { units: 3, rank: 2, change: null }],
      // First the week before with 4, now third
      ["deal50", { units: 2, rank: 3, change: -2 }],
    ]);
    expect(countsOf(week.filters.soldWithin)).toEqual({ "7": 3, "30": 4 });

    // A month: deal50 and old both sold 6, the older id first
    expect(await slugs("soldWithin=30&sort=best_selling")).toEqual([
      "deal50",
      "old",
      "plain",
      "deal25",
    ]);
    // Places run in the list's order, ties included
    const month = await list("soldWithin=30&sort=best_selling");
    expect(month.products.map((p) => p.sales?.rank)).toEqual([1, 2, 3, 4]);
    // Without the window, cards carry no sales and no soldWithin counts are read
    const plain = await list("sort=best_selling");
    expect(plain.products.every((p) => p.sales === undefined)).toBe(true);
    expect(plain.filters.soldWithin).toBeUndefined();
  });

  it("refuses values that are not offered", async () => {
    for (const query of ["minDiscount=30", "addedWithin=3", "soldWithin=14", "soldWithin=x"]) {
      const res = await request(app).get(`/api/products?${query}`);
      expect(res.status, query).toBe(400);
    }
  });
});
