import { Types } from "mongoose";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Address } from "../modules/addresses/address.model.js";
import { Cart } from "../modules/cart/cart.model.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { Order, Package } from "../modules/orders/order.model.js";
import { placeOrder, type Draft } from "../modules/orders/place.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { post, rebuild } from "../modules/wallets/ledger.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { seedAccounts } from "../seed/accounts.js";
import { seedCatalog } from "../seed/catalog.js";
import { seedCheckout } from "../seed/checkout.js";
import { useTestDb } from "../test/db.js";
import { sendJob } from "../test/qstash.js";
import { demoReset } from "./demo-reset.js";
import { releaseEarnings } from "./release-earnings.js";

useTestDb({ replSet: true });
const app = createApp();
const DAY = 24 * 60 * 60 * 1000;

let sara: Types.ObjectId;
beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  await seedCheckout();
  sara = (await User.findOne({ email: "sara.karimi@example.com" }).orFail())._id;
}, 180_000);

/** One wallet-paid order of one offer, as checkout places it. */
async function buy(user: Types.ObjectId, offerId: Types.ObjectId) {
  const offer = await Offer.findById(offerId).orFail();
  const store = await Store.findById(offer.store).orFail();
  const ref = `hold_${Math.random()}`;
  await Reservation.create({ user, ref, expiresAt: new Date(Date.now() + 60_000) });
  const draft: Draft = {
    user: String(user),
    address: { city: "Erbil" },
    itemsTotalCents: offer.priceCents,
    shippingCents: 0,
    totalCents: offer.priceCents,
    walletCents: offer.priceCents,
    cardCents: 0,
    packages: [
      {
        store: String(store._id),
        storeSnapshot: { name: store.name, slug: store.slug!, isPlatform: store.isPlatform },
        items: [
          {
            offer: String(offer._id),
            title: "Visitor lamp",
            priceCents: offer.priceCents,
            quantity: 1,
          },
        ],
        itemsTotalCents: offer.priceCents,
        shippingCents: 0,
        discountShareCents: 0,
        commissionPercent: 5,
        commissionCents: Math.round(offer.priceCents * 0.05),
      },
    ],
  };
  await Offer.updateOne({ _id: offerId }, { $inc: { stock: -1 } });
  return (await placeOrder(draft, ref))!;
}

async function visitor(name: string, daysAgo: number) {
  const at = new Date(Date.now() - daysAgo * DAY);
  const user = await User.create({ name, email: `${name}@example.com`, lastActiveAt: at });
  await post([
    {
      wallet: { kind: "user", owner: user._id },
      type: "deposit",
      amountCents: 100000,
      ref: { kind: "payment", id: `pi_${name}` },
    },
  ]);
  return user._id;
}

/** Everything the reset is meant to settle, to compare two runs. */
async function snapshot() {
  const wallets = await Wallet.find(
    {},
    { _id: 0, kind: 1, owner: 1, availableCents: 1, pendingCents: 1 },
  )
    .sort({ kind: 1, owner: 1 })
    .lean();
  return {
    wallets,
    users: await User.countDocuments(),
    stores: await Store.countDocuments(),
    offers: await Offer.find({}, { _id: 0, priceCents: 1, stock: 1 }).sort({ _id: 1 }).lean(),
    orders: await Order.countDocuments(),
    entries: await LedgerEntry.countDocuments(),
  };
}

describe("6.16 nightly demo reset", () => {
  it("resets the seed, deletes inactive visitors with what they own and keeps active ones", async () => {
    const nova = await Offer.findOne({ priceCents: 89900 }).orFail();
    const novaStock = nova.stock;
    await Offer.updateOne({ _id: nova._id }, { priceCents: 1 });

    // An inactive visitor (8 days) with a store that sold to Sara and to an active visitor.
    const gone = await visitor("gone", 8);
    const goneStore = await Store.create({ name: "Gone Lamps", owner: gone });
    const lamp = await Offer.create({
      store: goneStore._id,
      variant: nova.variant,
      condition: "new",
      priceCents: 2000,
      stock: 5,
      handlingDays: 2,
    });
    const active = await visitor("active", 6);
    await buy(sara, lamp._id);
    await buy(sara, nova._id);
    const kept = await buy(active, lamp._id);
    await Cart.create({
      user: active,
      items: [{ offer: lamp._id, quantity: 1, seenPriceCents: 2000 }],
    });
    await Address.create({
      user: gone,
      label: "home",
      fullName: "Gone",
      phone: "+964 750 000 0000",
      street: "1 Street",
      city: "Duhok",
      country: "Iraq",
      lat: 36.86,
      lng: 42.99,
    });
    await Notification.create({ user: gone, category: "orders", kind: "order_placed", link: "/" });
    await User.updateOne({ _id: sara }, { name: "Sara Changed" });

    const res = await sendJob(app, "/internal/jobs/demo-reset", {});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deletedOrders: 2, deletedVisitors: 1 });

    // The seed is back: Sara's name, wallet, cart and addresses; the Nova's price and stock.
    const saraNow = await User.findById(sara).orFail();
    expect(saraNow.name).toBe("Sara Karimi");
    expect(await Wallet.findOne({ kind: "user", owner: sara })).toMatchObject({
      availableCents: 49850,
    });
    expect((await Cart.findOne({ user: sara }).orFail()).items).toHaveLength(4);
    expect(await Address.countDocuments({ user: sara })).toBe(2);
    expect(await Order.countDocuments({ user: sara })).toBe(0);
    expect(await Offer.findById(nova._id)).toMatchObject({ priceCents: 89900, stock: novaStock });

    // The inactive visitor is gone with their store, offer, wallets, entries and content.
    expect(await User.exists({ _id: gone })).toBeNull();
    expect(await Store.exists({ _id: goneStore._id })).toBeNull();
    expect(await Offer.exists({ _id: lamp._id })).toBeNull();
    expect(await Wallet.exists({ owner: { $in: [gone, goneStore._id] } })).toBeNull();
    expect(await Address.exists({ user: gone })).toBeNull();
    expect(await Notification.exists({ user: gone })).toBeNull();

    // The active visitor stays; their order keeps the deleted store's snapshot; the lamp left
    // their cart.
    expect(await User.exists({ _id: active })).not.toBeNull();
    const pkg = await Package.findOne({ order: kept._id }).orFail();
    expect(pkg.storeSnapshot).toMatchObject({ name: "Gone Lamps" });
    expect((await Cart.findOne({ user: active }).orFail()).items).toHaveLength(0);

    // Every wallet, the platform's revenue included, equals its remaining entries.
    for (const w of await Wallet.find()) expect(w.toObject()).toMatchObject(await rebuild(w._id));
    // The deleted store's earning is never released.
    await Package.updateOne(
      { _id: pkg._id },
      { status: "delivered", earningAvailableAt: new Date() },
    );
    expect(await releaseEarnings()).toBe(0);

    // Twice gives the same result.
    const first = await snapshot();
    expect(await demoReset()).toEqual({ deletedOrders: 0, deletedVisitors: 0 });
    expect(await snapshot()).toEqual(first);
  }, 180_000);

  it("refuses a call not signed by QStash", async () => {
    const res = await sendJob(app, "/internal/jobs/demo-reset", {}, "not-a-signature");
    expect(res.status).toBe(401);
  });

  it("runs the earnings release from its schedule", async () => {
    const res = await sendJob(app, "/internal/jobs/release-earnings", {});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ released: 0 });
  });
});
