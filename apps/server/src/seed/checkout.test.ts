import { beforeAll, describe, expect, it } from "vitest";
import { Address } from "../modules/addresses/address.model.js";
import { Cart } from "../modules/cart/cart.model.js";
import { nextOrderNumber } from "../modules/orders/order.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { User } from "../modules/users/user.model.js";
import { post, rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";
import { seedCatalog } from "./catalog.js";
import { seedCheckout } from "./checkout.js";

useTestDb({ replSet: true });

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
}, 120_000);

describe("seedCheckout", () => {
  it("gives Sara the Cart and Payment frames' state, and puts it back when run again", async () => {
    await seedCheckout();
    const user = (await User.findOne({ email: "sara.karimi@example.com" }))!._id;
    // Spend some, as a checkout would, then seed again.
    await post([
      {
        wallet: { kind: "user", owner: user },
        type: "order_payment",
        amountCents: -25000,
        ref: { kind: "order", id: "SA-1" },
      },
    ]);
    await seedCheckout();

    const wallet = (await Wallet.findOne({ kind: "user", owner: user }))!;
    expect(wallet.availableCents).toBe(49850);
    expect((await rebuild(wallet._id)).availableCents).toBe(49850);

    const cart = (await Cart.findOne({ user }))!;
    const active = cart.items.filter((i) => !i.savedForLater);
    expect(active).toHaveLength(3);
    expect(cart.items.filter((i) => i.savedForLater)).toHaveLength(1);
    const offers = await Offer.find({ _id: { $in: active.map((i) => i.offer) } });
    expect(offers.reduce((sum, o) => sum + o.priceCents, 0)).toBe(109200);

    const addresses = await Address.find({ user });
    expect(addresses.map((a) => a.label).sort()).toEqual(["home", "work"]);
    expect(addresses.find((a) => a.isDefault)?.street).toBe("60 Meter Street");

    expect(await nextOrderNumber()).toBe("SA-10482");
  }, 60_000);
});
