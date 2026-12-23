import { slugify } from "../lib/slug.js";
import { Address } from "../modules/addresses/address.model.js";
import { Cart } from "../modules/cart/cart.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Counter } from "../modules/orders/order.model.js";
import { GRADES, Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { post } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { STORES, type StoreKey } from "./catalog-data.js";

const SARA_WALLET_CENTS = 49850;

const sku = (title: string, ...axes: string[]) => [slugify(title), ...axes].join("-").toUpperCase();

async function offerId(store: StoreKey, variantSku: string, grade?: (typeof GRADES)[number]) {
  const which = {
    store: (await Store.findOne({ slug: slugify(STORES[store].name) }).orFail())._id,
    variant: (await Variant.findOne({ sku: variantSku }).orFail())._id,
    condition: grade ? ("used" as const) : ("new" as const),
    ...(grade && { grade }),
  };
  return (await Offer.findOne(which).orFail())._id;
}

const sara = {
  fullName: "Sara Karimi",
  phone: "+964 750 123 4567",
  city: "Erbil",
  country: "Iraq",
};

/**
 * Sara's checkout as the Cart, Payment and Addresses frames show it: $498.50 in her wallet,
 * three items ($1,092.00) plus Kite Buds saved for later, her Home and Work addresses, and the
 * order counter so her next order is SA-10482. Needs seedAccounts and seedCatalog first.
 */
export async function seedCheckout() {
  const user = (await User.findOne({ email: "sara.karimi@example.com" }).orFail())._id;

  // The ledger is the only way a balance moves, so the difference is posted as an adjustment.
  const wallet = await Wallet.findOne({ kind: "user", owner: user });
  const diff = SARA_WALLET_CENTS - (wallet?.availableCents ?? 0);
  if (diff !== 0) {
    await post([
      {
        wallet: { kind: "user", owner: user },
        type: "adjustment",
        amountCents: diff,
        ref: { kind: "seed", id: "demo" },
      },
    ]);
  }

  const line = (offer: unknown, seenPriceCents: number, savedForLater = false) => ({
    offer,
    quantity: 1,
    seenPriceCents,
    savedForLater,
  });
  const items = [
    line(await offerId("techhaus", sku("Nova X12 Pro", "256gb", "graphite")), 89900),
    line(
      await offerId("secondlife", sku("Aurel Studio wireless headphones", "sand"), "good"),
      15400,
    ),
    // Seen at $35, now $39: the cart shows the price change.
    line(await offerId("mobilehub", sku("Lumo Light bulb, 2-pack")), 3500),
    line(await offerId("dukan", sku("Kite Buds 2 noise cancelling earbuds", "white")), 8900, true),
  ];
  await Cart.updateOne({ user }, { $set: { items } }, { upsert: true });

  await Address.deleteMany({ user });
  await Address.insertMany([
    {
      ...sara,
      user,
      label: "home",
      street: "60 Meter Street",
      building: "Building 12, Floor 3",
      lat: 36.1985,
      lng: 44.0018,
      isDefault: true,
    },
    {
      ...sara,
      user,
      label: "work",
      street: "Empire Business Towers",
      building: "Tower B, Floor 9",
      lat: 36.2134,
      lng: 43.9658,
    },
  ]);

  // Numbers are SA-(10000 + seq). $max never moves the counter back onto a used number (the
  // nightly reset, 6.16, deletes Sara's orders, so SA-10482 is free again).
  await Counter.updateOne({ _id: "order" }, { $max: { seq: 481 } }, { upsert: true });
}
