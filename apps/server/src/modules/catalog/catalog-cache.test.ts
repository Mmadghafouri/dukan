import mongoose, { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTestDb } from "../../test/db.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { loadCatalog } from "./product-list.js";
import { Product } from "./product.model.js";
import { Variant } from "./variant.model.js";

useTestDb({ replSet: true });

let offer: Types.ObjectId;
const reads = () => vi.mocked(Product.find).mock.calls.length;
const price = async () => (await loadCatalog())[0][0]!.offer!.priceCents;

beforeEach(async () => {
  await Promise.all(
    [Product, Variant, Offer, Store].map((m) => (m as typeof Offer).deleteMany({})),
  );
  const store = await Store.create({ name: "TechHaus", owner: new Types.ObjectId() });
  const product = await Product.create({
    title: { en: "X1" },
    slug: "x1",
    brand: new Types.ObjectId(),
    category: new Types.ObjectId(),
    status: "live",
    createdBy: new Types.ObjectId(),
  });
  const variant = await Variant.create({ product: product._id, sku: "X1" });
  ({ _id: offer } = await Offer.create({
    store: store._id,
    variant: variant._id,
    condition: "new",
    priceCents: 900_00,
    stock: 5,
    handlingDays: 1,
  }));
  vi.spyOn(Product, "find");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadCatalog", () => {
  it("serves repeat calls from one read", async () => {
    expect(await price()).toBe(900_00);
    expect(await price()).toBe(900_00);
    expect(reads()).toBe(1);
  });

  it("reads again after any catalog write", async () => {
    await price();
    await Offer.updateOne({ _id: offer }, { priceCents: 850_00 });
    expect(await price()).toBe(850_00);
    expect(reads()).toBe(2);
  });

  it("keeps its read when a product page only counts a view", async () => {
    await price();
    // The same write openProduct makes
    await Product.findOneAndUpdate(
      { slug: "x1", status: "live" },
      { $inc: { viewCount: 1 } },
      { timestamps: false },
    );
    await price();
    expect(reads()).toBe(1);
  });

  it("does not keep a read made before a transaction's write committed", async () => {
    await mongoose.connection.transaction(async (session) => {
      await Offer.updateOne({ _id: offer }, { priceCents: 800_00 }, { session });
      // Read mid-transaction: it can only see the old price, so it must not be kept
      expect(await price()).toBe(900_00);
    });
    expect(await price()).toBe(800_00);
  });

  it("reads again after 30 s", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      await price();
      vi.setSystemTime(Date.now() + 31_000);
      await price();
      expect(reads()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
