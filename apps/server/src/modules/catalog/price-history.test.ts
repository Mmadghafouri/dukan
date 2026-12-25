import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { release, reserve } from "../checkout/reservation.js";
import { Offer } from "../stores/offer.model.js";
import { PricePoint, recordPrices, seedPriceHistory } from "./price-history.js";
import { Product } from "./product.model.js";
import { Variant } from "./variant.model.js";

useTestDb({ replSet: true });
const app = createApp();

let product: Types.ObjectId;
let variant: Types.ObjectId;
const addOffer = (priceCents: number, extra: object = {}) =>
  Offer.create({
    store: new Types.ObjectId(),
    variant,
    condition: "new",
    priceCents,
    stock: 5,
    handlingDays: 1,
    ...extra,
  });
const used = { condition: "used", grade: "good" };
const points = async () =>
  (await PricePoint.find({ product }).sort({ at: 1 }).lean()).map((p) => [p.newCents, p.usedCents]);

beforeEach(async () => {
  await Promise.all(
    [Product, Variant, Offer, PricePoint].map((m) => (m as typeof Offer).deleteMany({})),
  );
  ({ _id: product } = await Product.create({
    title: { en: "X1" },
    slug: "x1",
    brand: new Types.ObjectId(),
    category: new Types.ObjectId(),
    status: "live",
    createdBy: new Types.ObjectId(),
  }));
  ({ _id: variant } = await Variant.create({ product, sku: "X1" }));
});

describe("recordPrices", () => {
  it("adds a point when the best price changes, and none when it does not", async () => {
    const cheap = await addOffer(900_00);
    const dear = await addOffer(950_00);
    await recordPrices([cheap._id]);
    expect(await points()).toEqual([[900_00, null]]);

    // The dearer offer moves, but the best price stays $900.
    await dear.set({ priceCents: 940_00 }).save();
    await recordPrices([dear._id]);
    expect(await points()).toHaveLength(1);

    await cheap.set({ priceCents: 880_00 }).save();
    await recordPrices([cheap._id]);
    expect(await points()).toEqual([
      [900_00, null],
      [880_00, null],
    ]);
  });

  it("follows offers added, paused and sold out, for new and used", async () => {
    const fresh = await addOffer(900_00);
    await recordPrices([fresh._id]);
    const second = await addOffer(640_00, used);
    await recordPrices([second._id]);
    await fresh.set({ paused: true }).save();
    await recordPrices([fresh._id]);
    await second.set({ stock: 0 }).save();
    await recordPrices([second._id]);
    expect(await points()).toEqual([
      [900_00, null],
      [900_00, 640_00],
      [null, 640_00],
      [null, null],
    ]);
  });

  it("records several products in one call, each against its own last point", async () => {
    const mine = await addOffer(900_00);
    await recordPrices([mine._id]);
    const others = await Promise.all(
      ["x2", "x3"].map(async (slug, i) => {
        const p = await Product.create({
          title: { en: slug },
          slug,
          brand: new Types.ObjectId(),
          category: new Types.ObjectId(),
          status: "live",
          createdBy: new Types.ObjectId(),
        });
        const v = await Variant.create({ product: p._id, sku: slug });
        const offer = await Offer.create({
          store: new Types.ObjectId(),
          variant: v._id,
          condition: "used",
          grade: "good",
          priceCents: (500 + i) * 100,
          stock: 2,
          handlingDays: 1,
        });
        return { product: p._id, offer };
      }),
    );

    // X1's best price is unchanged, so only the two new products get a point.
    await recordPrices([mine._id, ...others.map((o) => o.offer._id)]);
    expect(await points()).toEqual([[900_00, null]]);
    for (const [i, { product: p }] of others.entries()) {
      const saved = await PricePoint.find({ product: p }).lean();
      expect(saved.map((s) => [s.newCents, s.usedCents])).toEqual([[null, (500 + i) * 100]]);
    }
  });

  it("is called when checkout takes the last one and when the hold is released", async () => {
    const last = await addOffer(900_00, { stock: 1 });
    await addOffer(950_00);
    await recordPrices([last._id]);
    await reserve(new Types.ObjectId(), "pi_1", [{ offer: last._id, quantity: 1 }]);
    await release("pi_1");
    expect(await points()).toEqual([
      [900_00, null],
      [950_00, null],
      [900_00, null],
    ]);
  });
});

describe("GET /api/products/:slug/price-history", () => {
  const get = (slug = "x1") => request(app).get(`/api/products/${slug}/price-history`);

  it("gives six months of seeded points with the lowest, highest and current price", async () => {
    await addOffer(899_00);
    await addOffer(640_00, used);
    await seedPriceHistory(product);
    const res = await get();
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.points.map((p: { newCents: number }) => p.newCents)).toEqual([
      999_00, 999_00, 979_00, 949_00, 929_00, 899_00,
    ]);
    expect(res.body.new).toEqual({
      lowestCents: 899_00,
      highestCents: 999_00,
      currentCents: 899_00,
    });
    expect(res.body.used).toEqual({
      lowestCents: 640_00,
      highestCents: 780_00,
      currentCents: 640_00,
    });
  });

  it("moves the point current at the window's start to it, and drops older ones", async () => {
    const year = 365 * 24 * 60 * 60 * 1000;
    await PricePoint.create([
      { product, at: new Date(Date.now() - 2 * year), newCents: 500_00 },
      { product, at: new Date(Date.now() - year), newCents: 400_00 },
    ]);
    const { body } = await get();
    expect(body.points).toHaveLength(1);
    expect(body.points[0].newCents).toBe(400_00);
    expect(Date.now() - Date.parse(body.points[0].at)).toBeLessThan(year / 1.9);
    expect(body.used).toBeNull();
  });

  it("is 404 for an unknown product", async () => {
    expect((await get("nope")).status).toBe(404);
  });
});
