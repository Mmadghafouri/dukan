import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { Address } from "../addresses/address.model.js";
import { Cart } from "../cart/cart.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Reservation } from "../checkout/reservation.model.js";
import { Discount, Redemption } from "../discounts/discount.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { post, rebuild } from "../wallets/ledger.js";
import { LedgerEntry } from "../wallets/ledger.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import { Order, Package, type PackageStatus } from "./order.model.js";

useTestDb({ replSet: true });
const app = createApp();

let cookie = "";
let otherCookie = "";
let userId: Types.ObjectId;
let addressId = "";
const offers: Record<string, string> = {};
const stock: Record<string, number> = {};

async function offerOf(product: string, store: string, priceCents: number) {
  const { _id } = await Product.findOne({ slug: product }).orFail();
  const variants = await Variant.find({ product: _id }).distinct("_id");
  const storeId = (await Store.findOne({ slug: store }).orFail())._id;
  return String(
    (await Offer.findOne({ variant: { $in: variants }, store: storeId, priceCents }).orFail())._id,
  );
}
const stockOf = async (offer: string) => (await Offer.findById(offer).orFail()).stock;
const cookieOf = (res: request.Response) =>
  (res.headers["set-cookie"] as unknown as string[]).map((c) => c.split(";")[0]).join("; ");
const balance = async () =>
  (await Wallet.findOne({ kind: "user", owner: userId }).lean())?.availableCents ?? 0;
const DEPOSIT = 200000;

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  offers.nova = await offerOf("iphone-16-pro", "techhaus", 89900);
  offers.aurel = await offerOf("marshall-monitor-iii-a-n-c", "secondlife", 15400);
  offers.bulb = await offerOf("xiaomi-smart-led-bulb-2-pack", "mobile-hub", 3900);
  offers.dukan = await offerOf("iphone-16-pro", "dukan", 90900);
  for (const offer of Object.values(offers)) stock[offer] = await stockOf(offer);
  const signUp = (email: string) =>
    request(app)
      .post("/api/auth/signup")
      .send({ name: "Sara", email, password: "correct horse battery" });
  const sara = await signUp("sara@example.com");
  cookie = cookieOf(sara);
  userId = new Types.ObjectId(sara.body.user.id as string);
  otherCookie = cookieOf(await signUp("other@example.com"));
  addressId = String(
    (
      await Address.create({
        user: userId,
        label: "home",
        fullName: "Sara Karimi",
        phone: "+964 750 123 4567",
        street: "100 Meter Street",
        city: "Erbil",
        country: "Iraq",
        lat: 36.19,
        lng: 44.01,
      })
    )._id,
  );
});

beforeEach(async () => {
  await Promise.all(
    [Cart, Discount, Redemption, Wallet, LedgerEntry, Order, Package, Reservation].map((m) =>
      (m as typeof Cart).deleteMany({}),
    ),
  );
  for (const offer of Object.values(offers)) {
    await Offer.updateOne({ _id: offer }, { stock: stock[offer] });
  }
  await post([
    {
      wallet: { kind: "user", owner: userId },
      type: "deposit",
      amountCents: DEPOSIT,
      ref: { kind: "payment", id: "pi_deposit" },
    },
  ]);
});

/** Buys the offers by wallet alone and returns the order's packages by store slug. */
async function buy(names: string[], code?: string) {
  for (const name of names) {
    await request(app)
      .post("/api/cart/items")
      .set("Cookie", cookie)
      .send({ offerId: offers[name] });
  }
  const res = await request(app)
    .post("/api/checkout/pay")
    .set("Cookie", cookie)
    .send({ addressId, code });
  expect(res.status).toBe(201);
  const order = await Order.findOne({ number: res.body.orderNumber }).orFail();
  const packages = await Package.find({ order: order._id });
  return Object.fromEntries(packages.map((p) => [p.storeSnapshot!.slug!, p]));
}

const cancel = (id: unknown, as = cookie) =>
  request(app)
    .post(`/api/packages/${String(id)}/cancel`)
    .set("Cookie", as);

/** Every wallet's balance matches its ledger, and no money appeared or vanished. */
async function expectLedgerSound() {
  for (const w of await Wallet.find().lean()) {
    expect(await rebuild(w._id)).toEqual({
      availableCents: w.availableCents,
      pendingCents: w.pendingCents,
    });
  }
  const [sum] = await LedgerEntry.aggregate<{ total: number }>([
    { $group: { _id: null, total: { $sum: "$amountCents" } } },
  ]);
  expect(sum?.total).toBe(DEPOSIT);
}

describe("POST /api/packages/:id/cancel", () => {
  it("is 401 signed out, 400 for a bad id, 404 for someone else's or no package", async () => {
    const { techhaus } = await buy(["nova"]);
    expect((await request(app).post(`/api/packages/${techhaus!.id}/cancel`)).status).toBe(401);
    expect((await cancel("nope")).status).toBe(400);
    expect((await cancel(new Types.ObjectId())).status).toBe(404);
    expect((await cancel(techhaus!.id, otherCookie)).status).toBe(404);
    expect((await Package.findById(techhaus!.id).orFail()).status).toBe("paid");
  });

  it("refunds items + shipping − the discount share and reverses the package's money", async () => {
    await Discount.create({
      code: "SAVE10",
      kind: "percent",
      percent: 10,
      maxCents: 5000,
      startsAt: new Date(Date.now() - 60_000),
    });
    const { "mobile-hub": hub, techhaus } = await buy(["nova", "aurel", "bulb"], "SAVE10");
    expect(hub).toMatchObject({
      itemsTotalCents: 3900,
      shippingCents: 499,
      discountShareCents: 179,
    });
    const before = await balance();

    const res = await cancel(hub!.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ refundCents: 3900 + 499 - 179 });
    expect(await balance()).toBe(before + 4220);

    const cancelled = await Package.findById(hub!.id).orFail();
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.history.map((h) => h.status)).toEqual(["paid", "cancelled"]);
    expect((await Package.findById(techhaus!.id).orFail()).status).toBe("paid");

    // Mobile Hub's pending earning is gone; TechHaus keeps theirs.
    const seller = async (store: Types.ObjectId) =>
      (await Wallet.findOne({ kind: "seller", owner: store }).orFail()).pendingCents;
    expect(await seller(hub!.store)).toBe(0);
    expect(await seller(techhaus!.store)).toBe(89900 - 4495);
    const refs = await LedgerEntry.find({ "ref.id": hub!.id }).sort({ _id: 1 }).lean();
    expect(refs.map((e) => [e.type, e.amountCents])).toEqual([
      ["seller_earning", 4204],
      ["commission", 195],
      ["discount_cost", -179],
      ["refund", 4220],
      ["seller_earning", -4204],
      ["commission", -195],
      ["discount_cost", 179],
    ]);
    expect(await stockOf(offers.bulb!)).toBe(stock[offers.bulb!]);
    expect(await stockOf(offers.nova!)).toBe(stock[offers.nova!]! - 1);
    await expectLedgerSound();

    const order = await request(app)
      .get(`/api/orders/${(await Order.findOne().orFail()).number}`)
      .set("Cookie", cookie);
    expect(order.body.status).toBe("paid");

    // The wallet history names the order for the payment and the refund.
    const wallet = await request(app).get("/api/wallet").set("Cookie", cookie);
    const number = (await Order.findOne().orFail()).number;
    expect(wallet.body.entries.slice(0, 2)).toMatchObject([
      { type: "refund", amountCents: 4220, orderNumber: number, refundFor: "cancel" },
      { type: "order_payment", orderNumber: number },
    ]);
    expect(wallet.body.totals).toEqual({
      depositedCents: DEPOSIT,
      deposits: 1,
      spentCents: -wallet.body.entries[1].amountCents,
      payments: 1,
      refundedCents: 4220,
      refunds: 1,
    });
  });

  it("is allowed while Checking", async () => {
    const { techhaus } = await buy(["nova"]);
    await Package.updateOne({ _id: techhaus!._id }, { status: "checking" });
    expect((await cancel(techhaus!.id)).status).toBe(200);
    expect(await balance()).toBe(DEPOSIT);
    await expectLedgerSound();
  });

  it.each<PackageStatus>(["sending", "delivered", "return_requested", "returned", "cancelled"])(
    "is refused once %s, and changes nothing",
    async (status) => {
      const { techhaus } = await buy(["nova"]);
      await Package.updateOne({ _id: techhaus!._id }, { status });
      const entries = await LedgerEntry.countDocuments();
      const res = await cancel(techhaus!.id);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("not_cancellable");
      expect(await LedgerEntry.countDocuments()).toBe(entries);
      expect(await stockOf(offers.nova!)).toBe(stock[offers.nova!]! - 1);
    },
  );

  it("cancels only once when asked twice", async () => {
    const { techhaus } = await buy(["nova"]);
    const [a, b] = await Promise.all([cancel(techhaus!.id), cancel(techhaus!.id)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await balance()).toBe(DEPOSIT);
    expect(await stockOf(offers.nova!)).toBe(stock[offers.nova!]);
    await expectLedgerSound();
  });

  it("reverses Dukan's own package from the platform wallet", async () => {
    const { dukan } = await buy(["dukan"]);
    expect(dukan).toMatchObject({ commissionPercent: 100, commissionCents: 90900 });
    expect((await cancel(dukan!.id)).status).toBe(200);
    expect(await balance()).toBe(DEPOSIT);
    expect((await Wallet.findOne({ kind: "platform" }).orFail()).availableCents).toBe(0);
    await expectLedgerSound();
  });
});
