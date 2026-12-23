import { beforeAll, describe, expect, it } from "vitest";
import { verifyPassword } from "../modules/auth/password.js";
import { Cart } from "../modules/cart/cart.model.js";
import { reserve } from "../modules/checkout/reservation.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { Discount, Redemption } from "../modules/discounts/discount.model.js";
import { nextOrderNumber, Order, Package } from "../modules/orders/order.model.js";
import { placeOrder, type Draft } from "../modules/orders/place.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";
import { seedCatalog } from "./catalog.js";
import { seedCheckout } from "./checkout.js";
import { seedDiscounts } from "./discounts.js";
import { resetSaraForE2e } from "./e2e-reset.js";

useTestDb({ replSet: true });

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  await seedDiscounts();
  await seedCheckout();
}, 120_000);

describe("resetSaraForE2e", () => {
  it("undoes Sara's orders everywhere and gives her SA-10482, an empty cart and a password", async () => {
    const user = (await User.findOne({ email: "sara.karimi@example.com" }))!._id;
    const lines = (await Cart.findOne({ user }))!.items.filter((i) => !i.savedForLater);
    const offers = await Offer.find({ _id: { $in: lines.map((l) => l.offer) } });
    const stockBefore = new Map(offers.map((o) => [String(o._id), o.stock]));
    const code = (await Discount.findOne())!;

    // An order like the test's, paid $250 from the wallet, one package of it cancelled later.
    const packages: Draft["packages"] = [];
    for (const offer of offers) {
      const store = (await Store.findById(offer.store))!;
      packages.push({
        store: String(store._id),
        storeSnapshot: { name: store.name, slug: store.slug!, isPlatform: store.isPlatform },
        items: [{ offer: String(offer._id), priceCents: offer.priceCents, quantity: 1 }],
        itemsTotalCents: offer.priceCents,
        shippingCents: 0,
        discountShareCents: 100,
        commissionPercent: 5,
        commissionCents: Math.round(offer.priceCents * 0.05),
      });
    }
    const total = offers.reduce((s, o) => s + o.priceCents, 0) - 300;
    const draft: Draft = {
      user: String(user),
      address: {},
      discount: { code: code.code!, cents: 300 },
      itemsTotalCents: total + 300,
      shippingCents: 0,
      totalCents: total,
      walletCents: 25000,
      cardCents: total - 25000,
      packages,
    };
    const items = offers.map((o) => ({ offer: o._id, quantity: 1 }));
    await reserve(user, "pi_test", items, draft);
    const order = (await placeOrder(draft, "pi_test", "pi_test"))!;
    expect(order.number).toBe("SA-10482");
    await Package.updateOne({ order: order._id }, { status: "cancelled" });
    await Offer.updateOne({ _id: offers[0]!._id }, { $inc: { stock: 1 } }); // as cancel does
    // And a card payment still waiting, holding the stock.
    const spare = offers.find((o) => o.stock > 1)!;
    await reserve(user, "pi_open", [{ offer: spare._id, quantity: 1 }]);

    await resetSaraForE2e("e2e sara password");

    expect(await Order.countDocuments({ user })).toBe(0);
    expect(await Package.countDocuments({ user })).toBe(0);
    expect(await Reservation.countDocuments({ user, status: "held" })).toBe(0);
    for (const o of await Offer.find({ _id: { $in: offers.map((o) => o._id) } })) {
      expect(o.stock).toBe(stockBefore.get(String(o._id)));
    }
    expect(await LedgerEntry.countDocuments({ "ref.id": order.number })).toBe(0);
    for (const wallet of await Wallet.find()) {
      const sums = await rebuild(wallet._id);
      expect(wallet.availableCents).toBe(sums.availableCents);
      expect(wallet.pendingCents).toBe(sums.pendingCents);
      if (wallet.kind !== "user") expect(sums).toEqual({ availableCents: 0, pendingCents: 0 });
    }
    const wallet = (await Wallet.findOne({ kind: "user", owner: user }))!;
    expect(wallet.availableCents).toBe(49850);
    expect(await Redemption.countDocuments({ order: order.number })).toBe(0);
    expect((await Discount.findById(code._id))!.usedCount).toBe(code.usedCount);

    const cart = (await Cart.findOne({ user }))!;
    expect(cart.items.filter((i) => !i.savedForLater)).toHaveLength(0);
    const sara = (await User.findById(user).select("+passwordHash"))!;
    expect(await verifyPassword("e2e sara password", sara.passwordHash!)).toBe(true);
    expect(await nextOrderNumber()).toBe("SA-10482");
  }, 60_000);
});
