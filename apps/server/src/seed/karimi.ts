import { slugify } from "../lib/slug.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Order, Package, type PackageStatus } from "../modules/orders/order.model.js";
import { earningCents } from "../modules/orders/place.js";
import { RETURN_DAYS } from "../modules/orders/return.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { post, rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";

const DAY = 86_400_000;
// That day at this hour (UTC), but never later than a minute ago.
const at = (daysAgo: number, hour = 10) => {
  const day = Date.now() - (Date.now() % DAY) - daysAgo * DAY;
  return new Date(Math.min(day + hour * 3_600_000, Date.now() - 60_000));
};

const BUYERS = {
  ali: { email: "ali.hassan@example.com", city: "Baghdad" },
  lena: { email: "lena.mansour@example.com", city: "Erbil" },
  omar: { email: "omar.rahimi@example.com", city: "Duhok" },
};

// Karimi Tech's offers (seed/products-data.ts) by the variant's SKU.
const ITEMS = {
  novaX12: {
    sku: "NOVA-X12-128GB-SILVER",
    title: "Nova X12",
    options: [
      ["Storage", "128 GB"],
      ["Colour", "Silver"],
    ],
  },
  buds: {
    sku: "AUREL-BUDS-PRO-EARBUDS-MIDNIGHT",
    title: "Aurel Buds Pro earbuds",
    options: [["Colour", "Midnight"]],
  },
  orra9: {
    sku: "ORRA-9-256GB-CORAL",
    title: "Orra 9",
    options: [
      ["Storage", "256 GB"],
      ["Colour", "Coral"],
    ],
  },
  halden: {
    sku: "HALDEN-S-SMARTWATCH-44-MM-MIDNIGHT",
    title: "Halden S smartwatch, 44 mm",
    options: [["Colour", "Midnight"]],
  },
  orraLite: {
    sku: "ORRA-9-LITE-128GB-SAGE",
    title: "Orra 9 Lite",
    options: [
      ["Storage", "128 GB"],
      ["Colour", "Sage"],
    ],
  },
  haldenLite: {
    sku: "HALDEN-S-LITE-40-MM-GOLD",
    title: "Halden S Lite, 40 mm",
    options: [["Colour", "Gold"]],
  },
  novaX11: {
    sku: "NOVA-X11-128GB-BLUE",
    title: "Nova X11",
    options: [
      ["Storage", "128 GB"],
      ["Colour", "Blue"],
    ],
    grade: "like_new" as const,
  },
} satisfies Record<string, { sku: string; title: string; options: string[][]; grade?: "like_new" }>;

// Orders of the last 30 days, newest first: 3 to handle, 2 on the way, 3 delivered inside the
// 7-day return window (pending earnings) and 5 whose earning is available.
const SALES: [number, keyof typeof BUYERS, keyof typeof ITEMS, number, PackageStatus, number?][] = [
  [0, "ali", "novaX12", 1, "paid"],
  [0, "lena", "buds", 2, "paid"],
  [1, "omar", "orra9", 1, "checking"],
  [2, "lena", "halden", 1, "sending"],
  [3, "ali", "orraLite", 1, "sending"],
  [4, "omar", "buds", 1, "delivered", 1],
  [6, "lena", "haldenLite", 1, "delivered", 3],
  [9, "ali", "halden", 2, "delivered", 6],
  [11, "omar", "novaX12", 1, "delivered", 9],
  [14, "lena", "orraLite", 1, "delivered", 12],
  [18, "ali", "orra9", 1, "delivered", 16],
  [22, "omar", "haldenLite", 1, "delivered", 20],
  [27, "lena", "novaX11", 1, "delivered", 25],
];
// Fixed numbers below SA-10482 (seed/checkout.ts), so the order counter never hands them out.
const numberOf = (i: number) => `SA-${10460 - i}`;
const STEPS: PackageStatus[] = ["paid", "checking", "sending", "delivered"];

/**
 * Karimi Tech's sales for the seller panel (A v2 · Seller dashboard, Packages, Wallet), by the
 * demo buyers Ali, Lena and Omar, dated back from today, with the ledger entries a checkout and
 * the earning release write. Safe to run twice: it first removes its own orders and their
 * entries. Needs seedAccounts and seedCatalog first.
 */
export async function seedKarimiSales() {
  const store = await Store.findOne({ slug: slugify("Karimi Tech") }).orFail();
  const numbers = SALES.map((_, i) => numberOf(i));
  const old = await Order.find({ number: { $in: numbers } }).distinct("_id");
  const oldPackages = await Package.find({ order: { $in: old } }).distinct("_id");
  const refs = { "ref.kind": "package" as const, "ref.id": { $in: oldPackages.map(String) } };
  const wallets: typeof old = await LedgerEntry.distinct("wallet", refs);
  await LedgerEntry.deleteMany(refs);
  for (const wallet of wallets) await Wallet.updateOne({ _id: wallet }, await rebuild(wallet));
  await Package.deleteMany({ _id: { $in: oldPackages } });
  await Order.deleteMany({ _id: { $in: old } });

  for (const [
    i,
    [daysAgo, buyerKey, itemKey, quantity, status, deliveredDaysAgo],
  ] of SALES.entries()) {
    const buyer = BUYERS[buyerKey];
    const item = ITEMS[itemKey];
    const { _id: user, name } = await User.findOne({ email: buyer.email }).orFail();
    const variant = await Variant.findOne({ sku: item.sku }).orFail();
    const grade = "grade" in item ? item.grade : undefined;
    const offer = await Offer.findOne({
      store: store._id,
      variant: variant._id,
      condition: grade ? "used" : "new",
    }).orFail();

    const itemsTotalCents = offer.priceCents * quantity;
    const shippingCents = itemsTotalCents >= 5000 ? 0 : 499;
    const commissionCents = Math.round(itemsTotalCents * 0.05);
    const placedAt = at(daysAgo);
    const deliveredAt = deliveredDaysAgo === undefined ? undefined : at(deliveredDaysAgo, 15);
    const availableAt = deliveredAt && new Date(deliveredAt.getTime() + RETURN_DAYS * DAY);
    const released = availableAt && availableAt <= new Date();

    const order = await Order.create({
      number: numberOf(i),
      user,
      address: { fullName: name, city: buyer.city, country: "Iraq" },
      itemsTotalCents,
      shippingCents,
      totalCents: itemsTotalCents + shippingCents,
      walletCents: 0,
      cardCents: itemsTotalCents + shippingCents,
      createdAt: placedAt,
    });
    const steps = STEPS.slice(0, STEPS.indexOf(status) + 1);
    const pkg = await Package.create({
      order: order._id,
      user,
      store: store._id,
      storeSnapshot: { name: store.name, slug: store.slug, isPlatform: false },
      items: [
        {
          offer: offer._id,
          productSlug: slugify(item.title),
          title: item.title,
          image: variant.image,
          options: item.options.map(([label, value]) => ({ label, value })),
          condition: offer.condition,
          grade: offer.grade,
          priceCents: offer.priceCents,
          quantity,
        },
      ],
      itemsTotalCents,
      shippingCents,
      discountShareCents: 0,
      commissionPercent: 5,
      commissionCents,
      status,
      // A day between steps, delivery on its own date.
      history: steps.map((s, n) => ({
        status: s,
        at: s === "delivered" ? deliveredAt : new Date(placedAt.getTime() + n * 3_600_000),
      })),
      deliveredAt,
      earningAvailableAt: availableAt,
      earningReleasedAt: released ? availableAt : undefined,
      createdAt: placedAt,
    });

    const wallet = { kind: "seller" as const, owner: store._id };
    const ref = { kind: "package" as const, id: String(pkg._id) };
    const earning = earningCents(pkg);
    await post([
      { wallet, type: "seller_earning", bucket: "pending", amountCents: earning, ref },
      { wallet: { kind: "platform" }, type: "commission", amountCents: commissionCents, ref },
      ...(released
        ? [
            {
              wallet,
              type: "seller_earning" as const,
              bucket: "pending" as const,
              amountCents: -earning,
              ref,
            },
            { wallet, type: "seller_earning" as const, amountCents: earning, ref },
          ]
        : []),
    ]);
  }
}
