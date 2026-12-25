import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { Cart } from "../cart/cart.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Discount } from "../discounts/discount.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { post } from "../wallets/ledger.js";
import { LedgerEntry } from "../wallets/ledger.model.js";
import { Wallet } from "../wallets/wallet.model.js";

useTestDb({ replSet: true });
const app = createApp();

let cookie = "";
let userId: Types.ObjectId;
let nova = "";
let aurel = "";
let bulb = "";

async function offerOf(product: string, store: string, priceCents: number) {
  const { _id } = await Product.findOne({ slug: product }).orFail();
  const variants = await Variant.find({ product: _id }).distinct("_id");
  const storeId = (await Store.findOne({ slug: store }).orFail())._id;
  return String(
    (await Offer.findOne({ variant: { $in: variants }, store: storeId, priceCents }).orFail())._id,
  );
}

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  nova = await offerOf("iphone-16-pro", "techhaus", 89900);
  aurel = await offerOf("marshall-monitor-iii-a-n-c", "secondlife", 15400);
  bulb = await offerOf("xiaomi-smart-led-bulb-2-pack", "mobile-hub", 3900);
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email: "sara@example.com", password: "correct horse battery" });
  cookie = (res.headers["set-cookie"] as unknown as string[])
    .map((c) => c.split(";")[0])
    .join("; ");
  userId = new Types.ObjectId(res.body.user.id as string);
});

beforeEach(async () => {
  await Promise.all([Cart.deleteMany({}), Discount.deleteMany({}), Wallet.deleteMany({})]);
  await LedgerEntry.deleteMany({});
  for (const offerId of [nova, aurel, bulb]) {
    await request(app).post("/api/cart/items").set("Cookie", cookie).send({ offerId });
  }
  await post([
    {
      wallet: { kind: "user", owner: userId },
      type: "deposit",
      amountCents: 49850,
      ref: { kind: "payment", id: `pi_${Math.random()}` },
    },
  ]);
});

const quote = (body: object = {}) =>
  request(app).post("/api/checkout/quote").set("Cookie", cookie).send(body);

describe("POST /api/checkout/quote", () => {
  it("is 401 without sign-in", async () => {
    expect((await request(app).post("/api/checkout/quote").send({})).status).toBe(401);
  });

  it("quotes Sara's cart at $1,096.99: $250 from the wallet and $846.99 by card", async () => {
    const res = await quote({ walletCents: 25000 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      itemsTotalCents: 109200,
      shippingCents: 499,
      totalCents: 109699,
      wallet: { balanceCents: 49850, useCents: 25000 },
      cardCents: 84699,
    });
    expect(res.body.discount).toBeUndefined();
    expect(
      res.body.packages.map((p: Record<string, unknown>) => [
        (p.store as { slug: string }).slug,
        p.itemsTotalCents,
        p.shippingCents,
        p.discountShareCents,
        p.totalCents,
      ]),
    ).toEqual([
      ["techhaus", 89900, 0, 0, 89900],
      ["secondlife", 15400, 0, 0, 15400],
      ["mobile-hub", 3900, 499, 0, 4399],
    ]);
  });

  it("uses the whole balance by default and never more than the total", async () => {
    expect((await quote()).body).toMatchObject({ wallet: { useCents: 49850 }, cardCents: 59849 });
    expect((await quote({ walletCents: 0 })).body).toMatchObject({
      wallet: { useCents: 0 },
      cardCents: 109699,
    });
    await post([
      {
        wallet: { kind: "user", owner: userId },
        type: "deposit",
        amountCents: 100000,
        ref: { kind: "payment", id: "pi_big" },
      },
    ]);
    expect((await quote({ walletCents: 999999 })).body).toMatchObject({
      wallet: { balanceCents: 149850, useCents: 109699 },
      cardCents: 0,
    });
  });

  it("takes SAVE10 off the items only, keeping shipping, split across the packages", async () => {
    await Discount.create({
      code: "SAVE10",
      kind: "percent",
      percent: 10,
      maxCents: 5000,
      startsAt: new Date(Date.now() - 60_000),
    });
    const res = await quote({ code: "save10", walletCents: 25000 });
    expect(res.body).toMatchObject({
      discount: { code: "SAVE10", cents: 5000 },
      shippingCents: 499,
      totalCents: 104699,
      cardCents: 79699,
    });
    expect(
      res.body.packages.map((p: { discountShareCents: number }) => p.discountShareCents),
    ).toEqual([4116, 705, 179]);
    // Shipping is still judged before the discount: the bulb's package still pays it.
    expect(res.body.packages[2]).toMatchObject({ shippingCents: 499, totalCents: 4399 - 179 });
  });

  it("refuses a code it cannot use, with the reason", async () => {
    const res = await quote({ code: "NOPE" });
    expect(res.status).toBe(422);
    expect(res.body.error).toEqual({ code: "invalid_code", message: "That code isn’t valid." });
  });

  it("leaves out lines that can't be bought, and refuses a cart with none", async () => {
    await Offer.updateOne({ _id: aurel }, { stock: 0 });
    const res = await quote();
    expect(res.body.packages.map((p: { store: { slug: string } }) => p.store.slug)).toEqual([
      "techhaus",
      "mobile-hub",
    ]);
    expect(res.body.totalCents).toBe(89900 + 4399);
    await Offer.updateOne({ _id: aurel }, { stock: 1 });

    await Cart.deleteMany({});
    const empty = await quote();
    expect(empty.status).toBe(409);
    expect(empty.body.error.code).toBe("cart_empty");
  });

  it("checks its input", async () => {
    expect((await quote({ walletCents: -1 })).status).toBe(400);
    expect((await quote({ code: "" })).status).toBe(400);
  });
});
