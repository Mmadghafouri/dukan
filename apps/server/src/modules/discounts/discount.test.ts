import mongoose, { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { seedDiscounts } from "../../seed/discounts.js";
import { useTestDb } from "../../test/db.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { Discount, Redemption } from "./discount.model.js";
import { stateOf } from "../admin/discounts.routes.js";
import { checkDiscount, redeem, splitDiscount, type DiscountLine } from "./discount.js";

useTestDb({ replSet: true });

const DAY = 24 * 60 * 60 * 1000;
const sara = new Types.ObjectId();
// Sara's cart: iPhone 16 Pro (TechHaus), used Aurel Studio (SecondLife), Lumo bulb (Mobile Hub).
let cart: { lines: DiscountLine[] }[];

async function offerOf(product: string, store: string, priceCents: number) {
  const { _id } = await Product.findOne({ slug: product }).orFail();
  const variants = await Variant.find({ product: _id }).distinct("_id");
  const storeId = (await Store.findOne({ slug: store }).orFail())._id;
  return String(
    (await Offer.findOne({ variant: { $in: variants }, store: storeId, priceCents }).orFail())._id,
  );
}

const makeCode = (fields: Record<string, unknown> = {}) =>
  Discount.create({
    code: "TEST10",
    kind: "percent",
    percent: 10,
    startsAt: new Date(Date.now() - DAY),
    ...fields,
  });
const check = (code = "TEST10", firstOrder = true, packages = cart) =>
  checkDiscount(code, sara, packages, { firstOrder });
const refusal = (message: string) => ({ status: 422, code: "invalid_code", message });

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  cart = [
    { lines: [{ offerId: await offerOf("iphone-16-pro", "techhaus", 89900), totalCents: 89900 }] },
    {
      lines: [
        {
          offerId: await offerOf("marshall-monitor-iii-a-n-c", "secondlife", 15400),
          totalCents: 15400,
        },
      ],
    },
    {
      lines: [
        {
          offerId: await offerOf("xiaomi-smart-led-bulb-2-pack", "mobile-hub", 3900),
          totalCents: 3900,
        },
      ],
    },
  ];
});

beforeEach(async () => {
  await Discount.deleteMany({});
  await Redemption.deleteMany({});
});

describe("splitDiscount", () => {
  it("splits by package totals and the last package takes the remainder", () => {
    expect(splitDiscount(5000, [89900, 15400, 3900])).toEqual([4116, 705, 179]);
    expect(splitDiscount(1000, [0, 15400, 0])).toEqual([0, 1000, 0]);
  });

  it("always adds up to the discount", () => {
    for (let n = 0; n < 200; n++) {
      const totals = Array.from(
        { length: 1 + (n % 5) },
        (_, i) => ((n * 7919 + i * 104729) % 50000) + 1,
      );
      const discount = Math.min(
        n * 37 + 1,
        totals.reduce((a, b) => a + b, 0),
      );
      const shares = splitDiscount(discount, totals);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(discount);
      shares.forEach((share, i) => expect(share).toBeLessThanOrEqual(totals[i]!));
    }
  });
});

describe("checkDiscount", () => {
  it("takes a percent off the whole cart, capped, split across the packages", async () => {
    await makeCode({ maxCents: 5000 });
    const { discountCents, shares } = await check("test10");
    // 10% of $1,092 is $109.20, capped at $50.
    expect(discountCents).toBe(5000);
    expect(shares).toEqual([4116, 705, 179]);
  });

  it("takes a fixed amount, never more than what it applies to", async () => {
    await makeCode({ kind: "fixed", percent: undefined, amountCents: 50000 });
    expect((await check()).discountCents).toBe(50000);
    await Discount.updateOne({}, { amountCents: 200000 });
    expect((await check()).discountCents).toBe(109200);
  });

  it("applies a category code to the category and everything under it", async () => {
    const { Category } = await import("../catalog/category.model.js");
    const audio = (await Category.findOne({ slug: "audio" }).orFail())._id;
    await makeCode({ percent: 15, maxCents: 3000, scope: { kind: "category", id: audio } });
    expect(await check()).toMatchObject({ discountCents: 2310, shares: [0, 2310, 0] });
  });

  it("applies a store or product code to that store's or product's lines only", async () => {
    const techhaus = (await Store.findOne({ slug: "techhaus" }).orFail())._id;
    await makeCode({
      kind: "fixed",
      percent: undefined,
      amountCents: 1000,
      scope: { kind: "store", id: techhaus },
    });
    expect((await check()).shares).toEqual([1000, 0, 0]);

    const bulb = (await Product.findOne({ slug: "xiaomi-smart-led-bulb-2-pack" }).orFail())._id;
    await Discount.deleteMany({});
    await makeCode({ scope: { kind: "product", id: bulb } });
    expect(await check()).toMatchObject({ discountCents: 390, shares: [0, 0, 390] });
  });

  it("refuses a code that does not apply to anything in the cart", async () => {
    await makeCode({ scope: { kind: "product", id: new Types.ObjectId() } });
    await expect(check()).rejects.toMatchObject(
      refusal("This code doesn’t apply to the items in your cart."),
    );
  });

  it("refuses unknown, not started, ended and paused codes", async () => {
    await expect(check("NOPE")).rejects.toMatchObject(refusal("That code isn’t valid."));
    const code = await makeCode({ startsAt: new Date(Date.now() + DAY) });
    await expect(check()).rejects.toMatchObject(refusal("This code isn’t active yet."));
    code.set({ startsAt: new Date(Date.now() - 2 * DAY), endsAt: new Date(Date.now() - DAY) });
    await code.save();
    await expect(check()).rejects.toMatchObject(refusal("This code has ended."));
    code.set({ endsAt: undefined, active: false });
    await code.save();
    await expect(check()).rejects.toMatchObject(refusal("This code is paused."));
  });

  it("refuses a code used up, or used up by this buyer", async () => {
    const code = await makeCode({ maxUses: 2, usedCount: 2 });
    await expect(check()).rejects.toMatchObject(refusal("This code has been used up."));
    code.set({ maxUses: 3, maxUsesPerUser: 1 });
    await code.save();
    await Redemption.create({ discount: code._id, user: sara, order: "SA-10001" });
    await expect(check()).rejects.toMatchObject(refusal("You have already used this code."));
  });

  it("keeps first-order codes to a first order", async () => {
    await makeCode({ firstOrderOnly: true });
    await expect(check("TEST10", false)).rejects.toMatchObject(
      refusal("This code is for a first order only."),
    );
    expect((await check("TEST10", true)).discountCents).toBe(10920);
  });

  it("needs the order's item total to reach the minimum", async () => {
    await makeCode({ minTotalCents: 109201 });
    await expect(check()).rejects.toMatchObject(
      refusal("This code needs an order of $1092.01 or more."),
    );
    await Discount.updateOne({}, { minTotalCents: 109200 });
    expect((await check()).discountCents).toBe(10920);
  });
});

describe("redeem", () => {
  const redeemIn = (id: Types.ObjectId, order: string, user = sara) =>
    mongoose.connection.transaction((session) => redeem(id, user, order, session));

  it("counts each use and stops at the total limit", async () => {
    const code = await makeCode({ maxUses: 2 });
    await redeemIn(code._id, "SA-1");
    await redeemIn(code._id, "SA-2", new Types.ObjectId());
    await expect(redeemIn(code._id, "SA-3", new Types.ObjectId())).rejects.toMatchObject(
      refusal("This code has been used up."),
    );
    expect((await Discount.findById(code._id))!.usedCount).toBe(2);
  });

  it("stops at the buyer's limit and writes nothing for the refused use", async () => {
    const code = await makeCode({ maxUsesPerUser: 1 });
    await redeemIn(code._id, "SA-1");
    await expect(redeemIn(code._id, "SA-2")).rejects.toMatchObject(
      refusal("You have already used this code."),
    );
    expect((await Discount.findById(code._id))!.usedCount).toBe(1);
    expect(await Redemption.countDocuments()).toBe(1);
  });
});

describe("discount codes", () => {
  it("refuse a percent code without a percent and a scoped code without its target", async () => {
    await expect(makeCode({ percent: undefined })).rejects.toThrow("percent");
    await expect(makeCode({ scope: { kind: "store" } })).rejects.toThrow("what it applies to");
    await expect(
      makeCode({ kind: "fixed", percent: undefined, amountCents: 500, maxCents: 100 }),
    ).rejects.toThrow("no percent or cap");
    await expect(makeCode({ endsAt: new Date(Date.now() - 2 * DAY) })).rejects.toThrow(
      "after the start",
    );
  });

  it("seed as on the admin frame, and seeding again puts them back", async () => {
    await seedDiscounts();
    await Discount.updateOne({ code: "SAVE10" }, { usedCount: 133, active: false });
    await seedDiscounts();
    const codes = await Discount.find().sort({ code: 1 }).lean();
    expect(codes.map((c) => c.code)).toEqual([
      "AUDIO15",
      "AUTUMN25",
      "SAVE10",
      "TECHHAUS10",
      "WELCOME5",
    ]);
    expect(codes.find((c) => c.code === "SAVE10")).toMatchObject({
      percent: 10,
      maxCents: 5000,
      usedCount: 132,
      active: true,
    });
    // The dates count from today, so the frame's states hold whenever the seed runs
    expect(Object.fromEntries(codes.map((c) => [c.code, stateOf(c)]))).toEqual({
      AUDIO15: "active",
      AUTUMN25: "ended",
      SAVE10: "active",
      TECHHAUS10: "paused",
      WELCOME5: "active",
    });
  });
});
