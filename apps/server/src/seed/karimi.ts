import { slugify } from "../lib/slug.js";
import { Category } from "../modules/catalog/category.model.js";
import { Product } from "../modules/catalog/product.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Answer, Question } from "../modules/questions/question.model.js";
import { Review } from "../modules/reviews/review.model.js";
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
    sku: "IPHONE-16-128GB-SILVER",
    title: "iPhone 16",
    options: [
      ["Storage", "128 GB"],
      ["Colour", "Silver"],
    ],
  },
  buds: {
    sku: "PIXEL-BUDS-2A-MIDNIGHT",
    title: "Pixel Buds 2a",
    options: [["Colour", "Midnight"]],
  },
  orra9: {
    sku: "REDMI-NOTE-14-PRO-PLUS-5G-256GB-CORAL",
    title: "Redmi Note 14 Pro Plus 5G",
    options: [
      ["Storage", "256 GB"],
      ["Colour", "Coral"],
    ],
  },
  halden: {
    sku: "XIAOMI-WATCH-S4-MIDNIGHT",
    title: "Xiaomi Watch S4",
    options: [["Colour", "Midnight"]],
  },
  orraLite: {
    sku: "REDMI-NOTE-14-128GB-SAGE",
    title: "Redmi Note 14",
    options: [
      ["Storage", "128 GB"],
      ["Colour", "Sage"],
    ],
  },
  haldenLite: {
    sku: "REDMI-WATCH-5-GOLD",
    title: "Redmi Watch 5",
    options: [["Colour", "Gold"]],
  },
  novaX11: {
    sku: "IPHONE-15-128GB-BLUE",
    title: "iPhone 15",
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
// Reviews of delivered sales above, by their index in SALES (A v2 · Seller reviews).
const REVIEWS = [
  {
    sale: 12,
    stars: 5,
    title: "Fast delivery, phone like new",
    text: "Arrived a day early. Not a single scratch, and the battery health was 94% as promised.",
    likes: 3,
  },
  {
    sale: 5,
    stars: 4,
    title: "Good sound, case feels cheap",
    text: "The sound and noise cancelling are great for the price. The carry case is thin plastic though.",
    likes: 7,
    reply: {
      en: "Thanks Omar! We passed your note on the case to the brand.",
      fa: "ممنون عمر! نظرتان درباره کیف را به برند رساندیم.",
      ar: "شكرًا يا عمر! نقلنا ملاحظتك عن العلبة إلى العلامة التجارية.",
      ckb: "سوپاس عومەر! تێبینییەکەت دەربارەی کیسەکە گەیاندە براندەکە.",
    },
  },
  {
    sale: 6,
    stars: 2,
    title: "Strap arrived scratched",
    text: "The watch works fine but the strap had a deep scratch out of the box.",
    likes: 2,
    reply: {
      en: "Sorry about that. We sent you a new strap the same day, free of charge.",
      fa: "بابت این موضوع متأسفیم. همان روز یک بند تازه رایگان برایتان فرستادیم.",
      ar: "نعتذر عن ذلك. أرسلنا لك سوارًا جديدًا في اليوم نفسه مجانًا.",
      ckb: "ببورە بۆ ئەوە. هەمان ڕۆژ بەندێکی نوێمان بێ بەرامبەر بۆ ناردیت.",
    },
  },
];

// Questions about Karimi Tech's products (A v2 · Seller questions): two wait for Sara's answer.
const QUESTIONS: {
  by: keyof typeof BUYERS;
  item: keyof typeof ITEMS;
  text: string;
  daysAgo: number;
  answer?: string;
  likes?: number;
}[] = [
  {
    by: "lena",
    item: "novaX12",
    text: "Does the iPhone 16 come with a charger in the box?",
    daysAgo: 1,
  },
  {
    by: "omar",
    item: "novaX11",
    text: "Has the battery of the used iPhone 15 been replaced?",
    daysAgo: 2,
  },
  {
    by: "ali",
    item: "buds",
    text: "Can the Pixel Buds 2a connect to two devices at once?",
    daysAgo: 9,
    answer: "Yes. They pair with two devices and switch automatically when a call comes in.",
    likes: 9,
  },
  {
    by: "lena",
    item: "orra9",
    text: "Is the Redmi Note 14 Pro Plus 5G dual SIM?",
    daysAgo: 16,
    answer: "Yes: one physical SIM and one eSIM.",
    likes: 5,
  },
];

// Sara's submissions that are not live (A v2 · My products), by slug.
const SUBMITTED = ["iphone-16-pro-clear-case", "redmi-note-14-pro-plus-5g-256gb-coral-color"];

// Fixed numbers below SA-10482 (seed/checkout.ts), so the order counter never hands them out.
const numberOf = (i: number) => `SA-${10460 - i}`;
const STEPS: PackageStatus[] = ["paid", "checking", "sending", "delivered"];

/**
 * Karimi Tech's sales for the seller panel (A v2 · Seller dashboard, Packages, Wallet), by the
 * demo buyers Ali, Lena and Omar, dated back from today, with the ledger entries a checkout and
 * the earning release write; then its store profile, reviews of three sales and four questions. Safe to run twice: it first removes its own orders and their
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
  await Review.deleteMany({ package: { $in: oldPackages } });
  const oldQuestions = await Question.find({
    text: { $in: QUESTIONS.map((q) => q.text) },
  }).distinct("_id");
  await Answer.deleteMany({ question: { $in: oldQuestions } });
  await Question.deleteMany({ _id: { $in: oldQuestions } });
  await Store.updateOne(
    { _id: store._id },
    {
      email: "karimi.tech@example.com",
      phone: "+964 750 123 4567",
      country: "IQ",
      shipsWithinDays: 1,
      categories: await Category.find({ slug: { $in: ["phones", "audio"] } }).distinct("_id"),
    },
  );
  const packages: InstanceType<typeof Package>[] = [];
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

    packages.push(pkg);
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

  for (const { sale, reply, ...fields } of REVIEWS) {
    const pkg = packages[sale]!;
    const item = pkg.items[0]!;
    const offer = await Offer.findById(item.offer).orFail();
    await Review.create({
      ...fields,
      user: pkg.user,
      product: (await Variant.findById(offer.variant).orFail()).product,
      package: pkg._id,
      offer: offer._id,
      variant: offer.variant,
      options: item.options,
      store: store._id,
      storeSnapshot: { name: store.name, slug: store.slug },
      condition: offer.condition,
      grade: offer.grade,
      recommend: fields.stars >= 4,
      reply: reply
        ? {
            text: { ...reply, source: "en" },
            at: new Date(pkg.deliveredAt!.getTime() + 3_600_000),
          }
        : undefined,
      // Seeded totals already count these, so they are not tallied.
      createdAt: pkg.deliveredAt ?? undefined,
    });
  }

  for (const q of QUESTIONS) {
    const user = (await User.findOne({ email: BUYERS[q.by].email }).orFail())._id;
    const { product } = await Variant.findOne({ sku: ITEMS[q.item].sku }).orFail();
    const asked = await Question.create({ user, product, text: q.text, createdAt: at(q.daysAgo) });
    if (q.answer) {
      await Answer.create({
        question: asked._id,
        user: store.owner!,
        text: q.answer,
        badge: "seller",
        likes: q.likes,
        createdAt: at(q.daysAgo - 1),
      });
    }
  }

  // Sara's submissions: the earbuds went live, a case was rejected, a copy of Redmi Note 14 Pro Plus 5G was merged.
  const sara = store.owner!;
  await Product.updateOne({ slug: "pixel-buds-2a" }, { createdBy: sara });
  const oldProducts = await Product.find({ slug: { $in: SUBMITTED } }).distinct("_id");
  await Variant.deleteMany({ product: { $in: oldProducts } });
  await Product.deleteMany({ _id: { $in: oldProducts } });
  const [nova, orra, accessories] = await Promise.all([
    Product.findOne({ slug: "iphone-16-pro" }).orFail(),
    Product.findOne({ slug: "redmi-note-14-pro-plus-5g" }).orFail(),
    Category.findOne({ slug: "accessories" }).orFail(),
  ]);
  await Product.create([
    {
      slug: SUBMITTED[0],
      title: {
        en: "iPhone 16 Pro clear case",
        fa: "قاب شفاف iPhone 16 Pro",
        ar: "غطاء شفاف لهاتف iPhone 16 Pro",
        ckb: "کەیسی ڕوونی iPhone 16 Pro",
        source: "en",
      },
      images: nova.images.slice(0, 1),
      brand: nova.brand,
      category: accessories._id,
      status: "rejected",
      rejectReason: "The photos show a different phone model. Add photos of this case.",
      createdBy: sara,
      createdAt: at(21),
    },
    {
      slug: SUBMITTED[1],
      title: {
        en: "Redmi Note 14 Pro Plus 5G 256GB coral color",
        fa: "Redmi Note 14 Pro Plus 5G ۲۵۶ گیگ رنگ مرجانی",
        ar: "Redmi Note 14 Pro Plus 5G سعة 256 غيغابايت لون مرجاني",
        ckb: "Redmi Note 14 Pro Plus 5G ٢٥٦ گیگ ڕەنگی مەرجانی",
        source: "en",
      },
      images: orra.images.slice(0, 1),
      brand: orra.brand,
      category: orra.category,
      status: "merged",
      mergedInto: orra._id,
      createdBy: sara,
      createdAt: at(48),
    },
  ]);
}
