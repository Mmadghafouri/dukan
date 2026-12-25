import { Types } from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { stripe } from "../../lib/stripe.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { sendStripeEvent } from "../../test/stripe.js";
import { Address } from "../addresses/address.model.js";
import { Cart } from "../cart/cart.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { release, releaseExpired } from "../checkout/reservation.js";
import { Reservation } from "../checkout/reservation.model.js";
import { Discount, Redemption } from "../discounts/discount.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { post, rebuild } from "../wallets/ledger.js";
import { LedgerEntry, type LedgerType } from "../wallets/ledger.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import { Order, Package } from "./order.model.js";

useTestDb({ replSet: true });
const app = createApp();

let cookie = "";
let userId: Types.ObjectId;
let addressId = "";
let nova = "";
let aurel = "";
let bulb = "";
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
const balance = async () =>
  (await Wallet.findOne({ kind: "user", owner: userId }).lean())?.availableCents ?? 0;
const deposit = (amountCents: number) =>
  post([
    {
      wallet: { kind: "user", owner: userId },
      type: "deposit",
      amountCents,
      ref: { kind: "payment", id: `pi_${Math.random()}` },
    },
  ]);

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  nova = await offerOf("iphone-16-pro", "techhaus", 89900);
  aurel = await offerOf("marshall-monitor-iii-a-n-c", "secondlife", 15400);
  bulb = await offerOf("xiaomi-smart-led-bulb-2-pack", "mobile-hub", 3900);
  for (const offer of [nova, aurel, bulb]) stock[offer] = await stockOf(offer);
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email: "sara@example.com", password: "correct horse battery" });
  cookie = (res.headers["set-cookie"] as unknown as string[])
    .map((c) => c.split(";")[0])
    .join("; ");
  userId = new Types.ObjectId(res.body.user.id as string);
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
  for (const offer of [nova, aurel, bulb]) {
    await Offer.updateOne({ _id: offer }, { stock: stock[offer] });
    await request(app).post("/api/cart/items").set("Cookie", cookie).send({ offerId: offer });
  }
  await deposit(49850);
});
afterEach(() => vi.restoreAllMocks());

const pay = (body: object = {}) =>
  request(app)
    .post("/api/checkout/pay")
    .set("Cookie", cookie)
    .send({ addressId, ...body });
const mockIntent = (id = "pi_order") =>
  vi
    .spyOn(stripe!.paymentIntents, "create")
    .mockResolvedValue({ id, client_secret: `${id}_secret` } as never);
const succeeded = (id: string, cents: number) =>
  sendStripeEvent(app, "payment_intent.succeeded", {
    id,
    object: "payment_intent",
    amount: cents,
    amount_received: cents,
    metadata: { purpose: "order", userId: String(userId) },
  });
const ledger = async (type: LedgerType) =>
  (await LedgerEntry.find({ type }).sort({ _id: 1 }).lean()).map((e) => e.amountCents);

describe("POST /api/checkout/pay", () => {
  it("is 401 without sign-in, and 404 for an address that isn't the buyer's", async () => {
    expect((await request(app).post("/api/checkout/pay").send({})).status).toBe(401);
    const res = await pay({ addressId: String(new Types.ObjectId()) });
    expect(res.status).toBe(404);
    expect((await pay({ addressId: "nope" })).status).toBe(400);
  });

  it("by wallet alone: places the order at once with its packages and ledger", async () => {
    await deposit(100000);
    const res = await pay();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ orderNumber: expect.stringMatching(/^SA-1\d{4}$/) });

    const order = await Order.findOne({ number: res.body.orderNumber }).orFail();
    expect(order).toMatchObject({
      itemsTotalCents: 109200,
      shippingCents: 499,
      totalCents: 109699,
      walletCents: 109699,
      cardCents: 0,
      address: { fullName: "Sara Karimi", city: "Erbil" },
    });
    const packages = await Package.find({ order: order._id }).sort({ _id: 1 }).lean();
    expect(
      packages.map((p) => [
        p.storeSnapshot!.slug,
        p.itemsTotalCents,
        p.shippingCents,
        p.commissionPercent,
        p.commissionCents,
        p.status,
        p.history.map((h) => h.status),
      ]),
    ).toEqual([
      ["techhaus", 89900, 0, 5, 4495, "paid", ["paid"]],
      ["secondlife", 15400, 0, 5, 770, "paid", ["paid"]],
      ["mobile-hub", 3900, 499, 5, 195, "paid", ["paid"]],
    ]);
    expect(packages[0]!.items[0]).toMatchObject({
      productSlug: "iphone-16-pro",
      condition: "new",
      priceCents: 89900,
      quantity: 1,
    });

    expect(await balance()).toBe(149850 - 109699);
    expect(await ledger("order_payment")).toEqual([-109699]);
    // Seller pending earning: items − commission + the full shipping fee.
    expect(await ledger("seller_earning")).toEqual([85405, 14630, 4204]);
    expect(await ledger("commission")).toEqual([4495, 770, 195]);
    expect(await ledger("discount_cost")).toEqual([]);
    const seller = await Wallet.findOne({ kind: "seller", owner: packages[2]!.store }).orFail();
    expect(seller).toMatchObject({ availableCents: 0, pendingCents: 4204 });
    expect(await rebuild(seller._id)).toEqual({ availableCents: 0, pendingCents: 4204 });

    expect(await stockOf(nova)).toBe(stock[nova]! - 1);
    expect((await Cart.findOne({ user: userId }).orFail()).items).toHaveLength(0);
  });

  it("writes nothing if placing fails part way, and puts the stock back", async () => {
    await deposit(100000);
    vi.spyOn(LedgerEntry, "insertMany").mockRejectedValueOnce(new Error("database down"));
    expect((await pay()).status).toBe(500);
    expect(await Order.countDocuments()).toBe(0);
    expect(await Package.countDocuments()).toBe(0);
    expect(await balance()).toBe(149850);
    expect(await stockOf(nova)).toBe(stock[nova]);
  });

  it("wallet then card: holds the stock, and the webhook places SA order with $248.50 left", async () => {
    const create = mockIntent();
    const res = await pay({ walletCents: 25000 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ clientSecret: "pi_order_secret", paymentIntentId: "pi_order" });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 84699,
        metadata: { purpose: "order", userId: String(userId) },
      }),
    );
    expect(await Order.countDocuments()).toBe(0);
    expect(await stockOf(nova)).toBe(stock[nova]! - 1);
    expect(await balance()).toBe(49850);

    expect((await succeeded("pi_order", 84699)).status).toBe(200);
    // Stripe sends it again: still one order, one debit.
    expect((await succeeded("pi_order", 84699)).status).toBe(200);
    const orders = await Order.find().lean();
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      totalCents: 109699,
      walletCents: 25000,
      cardCents: 84699,
      paymentIntentId: "pi_order",
    });
    expect(await Package.countDocuments({ order: orders[0]!._id })).toBe(3);
    expect(await balance()).toBe(24850);
    expect(await ledger("order_payment")).toEqual([-25000]);
    expect(await stockOf(nova)).toBe(stock[nova]! - 1);
  });

  it("by card alone: the wallet is not touched", async () => {
    mockIntent("pi_card");
    expect((await pay({ walletCents: 0 })).status).toBe(201);
    await succeeded("pi_card", 109699);
    expect(await Order.findOne({ paymentIntentId: "pi_card" })).toMatchObject({
      walletCents: 0,
      cardCents: 109699,
    });
    expect(await balance()).toBe(49850);
    expect(await ledger("order_payment")).toEqual([]);
  });

  it("a failed card puts the stock back and leaves the wallet as it was", async () => {
    mockIntent("pi_fail");
    await pay({ walletCents: 25000 });
    await sendStripeEvent(app, "payment_intent.payment_failed", {
      id: "pi_fail",
      object: "payment_intent",
    });
    expect(await Order.countDocuments()).toBe(0);
    expect(await stockOf(nova)).toBe(stock[nova]);
    expect(await balance()).toBe(49850);
  });

  it("a card that succeeds after the hold ran out still places the order while stock is left", async () => {
    mockIntent("pi_late");
    await pay({ walletCents: 25000 });
    await Reservation.updateOne({ ref: "pi_late" }, { expiresAt: new Date(Date.now() - 1000) });
    await releaseExpired();
    expect(await stockOf(nova)).toBe(stock[nova]);
    await succeeded("pi_late", 84699);
    expect(await Order.countDocuments({ paymentIntentId: "pi_late" })).toBe(1);
    expect(await stockOf(nova)).toBe(stock[nova]! - 1);
    expect(await balance()).toBe(24850);
  });

  it("a late card whose stock is gone: no order, the card's money goes to the wallet", async () => {
    mockIntent("pi_gone");
    await pay({ walletCents: 25000 });
    await release("pi_gone");
    await Offer.updateOne({ _id: nova }, { stock: 0 });
    await succeeded("pi_gone", 84699);
    await succeeded("pi_gone", 84699);
    expect(await Order.countDocuments()).toBe(0);
    expect(await stockOf(aurel)).toBe(stock[aurel]);
    expect(await balance()).toBe(49850 + 84699);
  });

  it("ignores a succeeded order payment it has no hold for", async () => {
    expect((await succeeded("pi_unknown", 500)).status).toBe(200);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("splits the discount so the shares add up, and the platform pays it", async () => {
    await Discount.create({
      code: "SAVE10",
      kind: "percent",
      percent: 10,
      maxCents: 5000,
      startsAt: new Date(Date.now() - 60_000),
    });
    await deposit(100000);
    const res = await pay({ code: "SAVE10" });
    const order = await Order.findOne({ number: res.body.orderNumber }).orFail();
    expect(order.discount).toMatchObject({ code: "SAVE10", cents: 5000 });
    expect(order.totalCents).toBe(104699);
    const shares = (await Package.find({ order: order._id }).sort({ _id: 1 }).lean()).map(
      (p) => p.discountShareCents,
    );
    expect(shares).toEqual([4116, 705, 179]);
    expect(shares.reduce((a, b) => a + b)).toBe(5000);
    expect(await ledger("discount_cost")).toEqual([-4116, -705, -179]);
    // Sellers still get their full price minus commission.
    expect(await ledger("seller_earning")).toEqual([85405, 14630, 4204]);
    expect(await Discount.findOne({ code: "SAVE10" })).toMatchObject({ usedCount: 1 });
    expect(await Redemption.countDocuments({ order: order.number })).toBe(1);
  });

  it("counts a placed order, so a first-order code no longer applies", async () => {
    await Discount.create({
      code: "WELCOME5",
      kind: "fixed",
      amountCents: 500,
      firstOrderOnly: true,
      startsAt: new Date(Date.now() - 60_000),
    });
    await deposit(100000);
    expect((await pay()).status).toBe(201);
    await request(app).post("/api/cart/items").set("Cookie", cookie).send({ offerId: bulb });
    const res = await request(app)
      .post("/api/checkout/quote")
      .set("Cookie", cookie)
      .send({ code: "WELCOME5" });
    expect(res.status).toBe(422);
  });

  it("gives Dukan's own package all of its price as platform revenue", async () => {
    const dukan = await offerOf("iphone-16-pro", "dukan", 90900);
    await Cart.deleteMany({});
    await request(app).post("/api/cart/items").set("Cookie", cookie).send({ offerId: dukan });
    await deposit(100000);
    const res = await pay();
    const [pkg] = await Package.find({
      order: (await Order.findOne({ number: res.body.orderNumber }))!._id,
    }).lean();
    expect(pkg).toMatchObject({ commissionPercent: 100, commissionCents: 90900 });
    expect(await ledger("commission")).toEqual([90900]);
    expect(await Wallet.countDocuments({ kind: "seller" })).toBe(0);
    await Offer.updateOne({ _id: dukan }, { $inc: { stock: 1 } });
  });

  it("refuses a card part under Stripe's $0.50", async () => {
    await deposit(100000);
    const small = await pay({ walletCents: 109699 - 30 });
    expect(small.status).toBe(422);
    expect(small.body.error.code).toBe("card_minimum");
  });
});

describe("POST /api/checkout/release", () => {
  const releaseHold = (paymentIntentId: string, as = cookie) =>
    request(app).post("/api/checkout/release").set("Cookie", as).send({ paymentIntentId });

  it("is 401 signed out, 400 for a bad id and 404 for a payment that isn't the buyer's", async () => {
    expect((await request(app).post("/api/checkout/release").send({})).status).toBe(401);
    expect((await releaseHold("nope")).status).toBe(400);
    expect((await releaseHold("pi_unknown")).status).toBe(404);
  });

  it("cancels the payment and puts the stock back at once", async () => {
    mockIntent("pi_dropped");
    await pay({ walletCents: 25000 });
    expect(await stockOf(nova)).toBe(stock[nova]! - 1);
    const cancel = vi.spyOn(stripe!.paymentIntents, "cancel").mockResolvedValue({} as never);

    expect((await releaseHold("pi_dropped")).status).toBe(204);
    expect(cancel).toHaveBeenCalledWith("pi_dropped");
    expect(await stockOf(nova)).toBe(stock[nova]);
    expect((await Reservation.findOne({ ref: "pi_dropped" }).lean())?.status).toBe("released");
    // Again: nothing left to release
    expect((await releaseHold("pi_dropped")).status).toBe(204);
    expect(await stockOf(nova)).toBe(stock[nova]);
  });

  it("keeps the hold when Stripe says the payment already went through", async () => {
    mockIntent("pi_paid");
    await pay({ walletCents: 25000 });
    vi.spyOn(stripe!.paymentIntents, "cancel").mockRejectedValue(
      Object.assign(new Error("succeeded"), { code: "payment_intent_unexpected_state" }),
    );
    const res = await releaseHold("pi_paid");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("payment_done");
    expect(await stockOf(nova)).toBe(stock[nova]! - 1);
  });

  it("answers 500 and keeps the hold when Stripe can't be reached", async () => {
    mockIntent("pi_offline");
    await pay({ walletCents: 25000 });
    vi.spyOn(stripe!.paymentIntents, "cancel").mockRejectedValue(new Error("connection reset"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await releaseHold("pi_offline");
    expect(res.status).toBe(500);
    expect(res.body.error.code).not.toBe("payment_done");
    expect((await Reservation.findOne({ ref: "pi_offline" }).lean())?.status).toBe("held");
  });
});
