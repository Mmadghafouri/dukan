import type { Types } from "mongoose";
import { inLocale } from "../lib/translated.js";
import { slugify } from "../lib/slug.js";
import { Category } from "../modules/catalog/category.model.js";
import { ProductType, visibleFields } from "../modules/catalog/product-type.model.js";
import { Product } from "../modules/catalog/product.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Order, Package, type PackageStatus } from "../modules/orders/order.model.js";
import { earningCents } from "../modules/orders/place.js";
import { RETURN_DAYS } from "../modules/orders/return.js";
import { Answer, Question } from "../modules/questions/question.model.js";
import { Review } from "../modules/reviews/review.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { post, rebuild, type Posting } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { t } from "./catalog-data.js";

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** The buyers of the marketplace's orders (seed/accounts.ts), with the city they ship to. */
export const ACTIVITY_BUYERS: [email: string, city: string][] = [
  ["omar.rahimi@example.com", "Duhok"],
  ["lena.mansour@example.com", "Erbil"],
  ["ali.hassan@example.com", "Baghdad"],
  ["daniel.petros@example.com", "Erbil"],
  ["zahra.ahmed@example.com", "Basra"],
  ["karzan.mahmoud@example.com", "Sulaymaniyah"],
  ["noor.saleh@example.com", "Mosul"],
  ["hassan.jaber@example.com", "Najaf"],
  ["rozhin.kareem@example.com", "Erbil"],
  ["yusuf.kamal@example.com", "Kirkuk"],
  ["shilan.omer@example.com", "Duhok"],
  ["mustafa.adel@example.com", "Baghdad"],
  ["dilan.rashid@example.com", "Halabja"],
  ["huda.faris@example.com", "Basra"],
];

export const ACTIVITY_ORDERS = 140;
// Fixed numbers below Karimi Tech's (SA-10448 to SA-10460), so the order counter never hands them out.
const numberOf = (i: number) => `SA-${10447 - i}`;
const NUMBERS = Array.from({ length: ACTIVITY_ORDERS }, (_, i) => numberOf(i));

/** The same "random" marketplace on every run (mulberry32). */
function randomFrom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type ReviewText = { title: string; text: string; pros: string[]; cons: string[] };
type Kind =
  | "phones"
  | "tablets"
  | "laptops"
  | "audio"
  | "wearables"
  | "accessories"
  | "fashion"
  | "home-and-kitchen"
  | "beauty"
  | "sports";
const r = (title: string, text: string, pros: string[] = [], cons: string[] = []): ReviewText => ({
  title,
  text,
  pros,
  cons,
});

// Reviews by department (electronics by its section): good (4 and 5 stars), mixed (3) and poor (1 and 2).
const REVIEWS: Record<Kind, { good: ReviewText[]; mixed: ReviewText[]; poor: ReviewText[] }> = {
  phones: {
    good: [
      r(
        "Fast and the battery lasts",
        "Apps open instantly and I end the day with 30% left. The screen is bright even outside at noon.",
        ["Battery", "screen"],
        [],
      ),
      r(
        "Camera is the reason to buy it",
        "Portraits and night shots look better than on my old phone by a mile. Video is stable while walking.",
        ["Camera", "video"],
        ["Heavy"],
      ),
      r(
        "Exactly as described",
        "Sealed box, genuine charger cable and the seller sent the invoice. Set up in ten minutes.",
        ["Genuine", "fast delivery"],
        [],
      ),
      r(
        "Great value for the price",
        "Feels like a phone that costs twice as much. Smooth scrolling and plenty of storage.",
        ["Price", "storage"],
        ["No charger in the box"],
      ),
    ],
    mixed: [
      r(
        "Good phone, warm when gaming",
        "Everyday use is great, but it gets warm after twenty minutes of games and drops the frame rate.",
        ["Everyday speed"],
        ["Heats up"],
      ),
    ],
    poor: [
      r(
        "Battery drains too fast",
        "After a week the battery barely lasts until the afternoon. The seller offered to check it.",
        [],
        ["Battery life"],
      ),
    ],
  },
  tablets: {
    good: [
      r(
        "Perfect for reading and video",
        "The screen is sharp and the speakers are loud enough for a room. My kids use it every day.",
        ["Screen", "speakers"],
        [],
      ),
      r(
        "Light and quick",
        "I take it to university for notes. It is light, wakes instantly and the battery lasts two days.",
        ["Weight", "battery"],
        [],
      ),
      r(
        "Replaced my laptop for travel",
        "With a keyboard case it handles email and documents fine. Charging is fast.",
        ["Portable", "fast charging"],
        ["Keyboard sold separately"],
      ),
    ],
    mixed: [
      r(
        "Nice screen, few apps for work",
        "Great for films, but some work apps are only phone versions stretched out.",
        ["Screen"],
        ["App support"],
      ),
    ],
    poor: [
      r(
        "Arrived with a dead pixel",
        "There is a bright dot near the corner. The return was accepted, waiting for the refund.",
        [],
        ["Dead pixel"],
      ),
    ],
  },
  laptops: {
    good: [
      r(
        "Quiet and powerful",
        "Compiles my projects in half the time of my old laptop and the fan almost never spins up.",
        ["Performance", "quiet"],
        [],
      ),
      r(
        "All-day battery for real",
        "I work on it from 9 to 5 unplugged. The keyboard is comfortable for long typing.",
        ["Battery", "keyboard"],
        ["Few ports"],
      ),
      r(
        "Great screen for photo editing",
        "Colours are accurate out of the box and the display is very bright.",
        ["Screen", "build"],
        ["Charger is bulky"],
      ),
    ],
    mixed: [
      r(
        "Fast, but the webcam is poor",
        "Performance is great. The webcam is grainy in normal room light, so I use my phone for calls.",
        ["Speed"],
        ["Webcam"],
      ),
    ],
    poor: [
      r(
        "Trackpad clicks unevenly",
        "The bottom left of the trackpad does not click. Contacted the seller for a replacement.",
        [],
        ["Trackpad"],
      ),
    ],
  },
  audio: {
    good: [
      r(
        "Noise cancelling is excellent",
        "On the bus I hear nothing but my music. Calls sound clear to the other side.",
        ["Noise cancelling", "calls"],
        [],
      ),
      r(
        "Comfortable for hours",
        "I wear them a whole workday without pressure on my ears. The sound is warm and detailed.",
        ["Comfort", "sound"],
        ["Case is large"],
      ),
      r(
        "Great bass, easy pairing",
        "Paired with my phone and laptop and switches between them on its own.",
        ["Bass", "multipoint"],
        [],
      ),
    ],
    mixed: [
      r(
        "Good sound, short battery",
        "The sound is great for the price, but I charge them every second day.",
        ["Sound"],
        ["Battery"],
      ),
    ],
    poor: [
      r(
        "Left side stopped working",
        "After two weeks the left earbud no longer charges. Waiting for the seller's answer.",
        [],
        ["Reliability"],
      ),
    ],
  },
  wearables: {
    good: [
      r(
        "Tracks everything I need",
        "Steps, sleep and heart rate match my gym's machines. The battery lasts over a week.",
        ["Battery", "accuracy"],
        [],
      ),
      r(
        "Looks smart with any outfit",
        "I wear it to work and to the gym. Swapping straps takes seconds.",
        ["Design", "straps"],
        [],
      ),
      r(
        "Notifications are reliable",
        "Messages and calls come through every time and the screen is readable in the sun.",
        ["Notifications", "screen"],
        ["Charger cable is short"],
      ),
    ],
    mixed: [
      r(
        "Nice watch, app is confusing",
        "The watch itself is great, but the phone app hides settings in strange places.",
        ["Hardware"],
        ["App"],
      ),
    ],
    poor: [
      r(
        "Strap broke in a month",
        "The clasp snapped after four weeks of normal use. The watch still works.",
        [],
        ["Strap quality"],
      ),
    ],
  },
  accessories: {
    good: [
      r(
        "Fits perfectly",
        "Snug fit, all the buttons work and the cut-outs line up exactly.",
        ["Fit", "quality"],
        [],
      ),
      r(
        "Charges fast",
        "Charges my phone from 10 to 60% in half an hour and stays cool.",
        ["Speed"],
        [],
      ),
      r(
        "Good quality for little money",
        "Feels solid and has survived a few drops already.",
        ["Price", "sturdy"],
        [],
      ),
    ],
    mixed: [
      r(
        "Works, but the cable is short",
        "Does the job, though I wish the cable were a metre longer.",
        ["Works well"],
        ["Short cable"],
      ),
    ],
    poor: [
      r(
        "Stopped working after a week",
        "It charged fine for a few days and then not at all.",
        [],
        ["Reliability"],
      ),
    ],
  },
  fashion: {
    good: [
      r(
        "True to size and comfortable",
        "I took my usual size and it fits well. The fabric is soft and did not shrink in the wash.",
        ["Fit", "fabric"],
        [],
      ),
      r(
        "Looks better than the photos",
        "The colour is rich and the stitching is neat. I got compliments the first day.",
        ["Colour", "finish"],
        [],
      ),
      r(
        "Great for every day",
        "I wear it several times a week and it still looks new.",
        ["Durable", "comfortable"],
        [],
      ),
    ],
    mixed: [
      r(
        "Nice, but runs small",
        "Good quality, but I should have ordered one size up.",
        ["Quality"],
        ["Runs small"],
      ),
    ],
    poor: [
      r(
        "Colour faded after one wash",
        "It lost a lot of colour the first time I washed it, even on cold.",
        [],
        ["Colour fades"],
      ),
    ],
  },
  "home-and-kitchen": {
    good: [
      r(
        "Use it every morning",
        "Easy to clean, quiet and does exactly what it should. It looks nice on the counter too.",
        ["Easy to clean", "quiet"],
        [],
      ),
      r(
        "Set up in minutes",
        "Connected to the app on the first try and works with voice commands.",
        ["Easy setup"],
        [],
      ),
      r(
        "Solid and well made",
        "Heavier than I expected in a good way. It feels like it will last for years.",
        ["Build quality"],
        ["Takes space"],
      ),
    ],
    mixed: [
      r(
        "Works well, a bit loud",
        "Does the job well, but it is louder than I hoped early in the morning.",
        ["Performance"],
        ["Noise"],
      ),
    ],
    poor: [
      r(
        "Arrived with a cracked part",
        "The lid had a crack out of the box. The seller is sending a new one.",
        [],
        ["Damaged in shipping"],
      ),
    ],
  },
  beauty: {
    good: [
      r(
        "My skin feels softer",
        "Two weeks in and my skin is less dry. A little goes a long way.",
        ["Results", "lasts long"],
        [],
      ),
      r(
        "Lovely scent that lasts",
        "I spray it in the morning and can still smell it in the evening.",
        ["Long lasting", "scent"],
        [],
      ),
      r(
        "Gentle and works",
        "No irritation on my sensitive skin and it absorbs quickly.",
        ["Gentle", "absorbs fast"],
        [],
      ),
    ],
    mixed: [
      r(
        "Nice, but small bottle",
        "I like it, but the bottle is smaller than I imagined for the price.",
        ["Quality"],
        ["Size"],
      ),
    ],
    poor: [
      r(
        "Not for sensitive skin",
        "It made my skin red after two uses, so I stopped.",
        [],
        ["Irritation"],
      ),
    ],
  },
  sports: {
    good: [
      r(
        "Comfortable on long runs",
        "Ran 15 km on the first day with no blisters. Good grip on wet roads.",
        ["Comfort", "grip"],
        [],
      ),
      r(
        "Solid for home workouts",
        "Stable, does not slide on the floor and feels well made.",
        ["Stable", "build"],
        [],
      ),
      r("Light and breathable", "Stays dry in the heat and does not rub.", ["Breathable"], []),
    ],
    mixed: [
      r(
        "Good, but takes time to break in",
        "Stiff for the first week, comfortable after that.",
        ["Support"],
        ["Break-in time"],
      ),
    ],
    poor: [
      r(
        "Sole came loose",
        "The sole started to peel after a month of running.",
        [],
        ["Durability"],
      ),
    ],
  },
};

// Questions by department, with the answer a seller or a buyer gives.
const QUESTIONS: Record<Kind, [question: string, answer: string][]> = {
  phones: [
    ["Is this the dual SIM version?", "Yes, one physical SIM and one eSIM."],
    ["Does it support 5G in Iraq?", "Yes, it works on the 5G networks in Erbil and Baghdad."],
    [
      "Is the warranty valid with the official importer?",
      "Yes, it comes with a 1-year warranty card from the importer.",
    ],
  ],
  tablets: [
    ["Does it work with a stylus?", "Yes, it supports the brand's pen, sold separately."],
    [
      "Can I put a SIM card in it?",
      "The Wi-Fi model has no SIM slot. Only the cellular version does.",
    ],
  ],
  laptops: [
    ["Is the keyboard backlit?", "Yes, with three brightness levels."],
    [
      "Can the memory be upgraded later?",
      "No, the memory is soldered. Choose the size you need now.",
    ],
    [
      "Does it have an Arabic keyboard?",
      "It has an English keyboard. We can add Arabic stickers for free.",
    ],
  ],
  audio: [
    [
      "Do they work with Android phones?",
      "Yes, they pair with any Bluetooth phone. Some app features are iPhone only.",
    ],
    ["Can I use them while running?", "Yes, they are sweat resistant and stay in place."],
    [
      "How long does a full charge take?",
      "About 90 minutes. Ten minutes gives around two hours of music.",
    ],
  ],
  wearables: [
    ["Is it waterproof for swimming?", "Yes, it is rated for swimming in a pool, not for diving."],
    ["Does it show messages in Arabic?", "Yes, Arabic and Persian notifications show correctly."],
  ],
  accessories: [
    ["Does it fit with a case on?", "Yes, with thin cases up to about 3 mm."],
    ["Is the cable included?", "Yes, a 1 m USB-C cable is in the box."],
  ],
  fashion: [
    ["Does it run true to size?", "Yes, take your usual size. Go one up if you like a loose fit."],
    ["Can it go in the washing machine?", "Yes, on a cold gentle cycle. Do not tumble dry."],
  ],
  "home-and-kitchen": [
    ["What plug does it come with?", "It comes with the two-pin European plug used in Iraq."],
    ["Is it dishwasher safe?", "The removable parts are. Wipe the base with a damp cloth."],
  ],
  beauty: [
    ["Is it suitable for oily skin?", "Yes, it is light and oil free."],
    ["Is this the original product?", "Yes, it comes sealed with the importer's sticker."],
  ],
  sports: [
    [
      "Are they good for wide feet?",
      "They run slightly narrow. Wide feet should go half a size up.",
    ],
    ["Is it suitable for beginners?", "Yes, it is a good first choice."],
  ],
};

// A store's reply under a poor or mixed review, in the four languages.
const REPLIES = [
  t(
    "Sorry to hear that. We have messaged you to arrange a replacement.",
    "متأسفیم. برای تعویض کالا به شما پیام دادیم.",
    "نأسف لذلك. راسلناك لترتيب الاستبدال.",
    "ببورە. نامەمان بۆ ناردیت بۆ ڕێکخستنی گۆڕینەوە.",
  ),
  t(
    "Thank you for the honest review. Your note has gone to our team.",
    "از نظر صادقانه‌تان ممنونیم. یادداشت شما به تیم ما رسید.",
    "شكرًا على تقييمك الصادق. وصلت ملاحظتك إلى فريقنا.",
    "سوپاس بۆ هەڵسەنگاندنە ڕاستگۆیانەکەت. تێبینییەکەت گەیشتە تیمەکەمان.",
  ),
  t(
    "We are sorry. Please use the return button on your order and we will refund you in full.",
    "متأسفیم. لطفاً از دکمه مرجوعی در سفارش استفاده کنید تا کل مبلغ را برگردانیم.",
    "نعتذر. استخدم زر الإرجاع في طلبك وسنعيد المبلغ كاملًا.",
    "ببورە. تکایە دوگمەی گەڕاندنەوە لە داواکارییەکەت بەکاربهێنە و هەموو پارەکەت دەگەڕێنینەوە.",
  ),
];

// How much of the marketplace each store sells.
const STORE_WEIGHTS: Record<string, number> = {
  techhaus: 3,
  "mobile-hub": 2.5,
  secondlife: 2.5,
  dukan: 0.6,
};

const ELECTRONICS = ["phones", "tablets", "laptops", "audio", "wearables", "accessories"];

/**
 * A busy marketplace for the demo: 140 orders over the last 60 days from 14 demo buyers, across
 * every store but Karimi Tech (whose seller panel keeps its own sales, seed/karimi.ts), with the
 * ledger entries a checkout and the earning release write; then reviews of about half the
 * delivered packages (some with the store's reply) and questions with answers on the best sellers.
 * The same data on every run. Safe to run twice: it first removes its own orders, reviews and
 * questions. Needs seedAccounts and seedCatalog first; the nightly reset runs it again.
 */
export async function seedActivity() {
  const random = randomFrom(10482);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
  const weighted = <T>(list: T[], weight: (item: T) => number) => {
    const total = list.reduce((sum, item) => sum + weight(item), 0);
    let left = random() * total;
    return list.find((item) => (left -= weight(item)) < 0) ?? list[list.length - 1]!;
  };
  // That many days ago at this hour, never later than a minute ago.
  const at = (daysAgo: number, hour: number) => {
    const day = Date.now() - (Date.now() % DAY) - daysAgo * DAY;
    return new Date(Math.min(day + hour * HOUR, Date.now() - 60_000));
  };

  const buyers = await Promise.all(
    ACTIVITY_BUYERS.map(async ([email, city]) => {
      const user = await User.findOne({ email }).orFail();
      return { id: user._id, name: user.name, city };
    }),
  );
  const buyerIds = buyers.map((b) => b.id);
  const questionTexts = Object.values(QUESTIONS).flatMap((list) => list.map(([q]) => q));

  // Back to a clean slate: the previous run's orders with their ledger entries, reviews and questions.
  const oldOrders = await Order.find({ number: { $in: NUMBERS } }).distinct("_id");
  const oldPackages = await Package.find({ order: { $in: oldOrders } }).distinct("_id");
  const refs = { "ref.kind": "package" as const, "ref.id": { $in: oldPackages.map(String) } };
  const wallets: Types.ObjectId[] = await LedgerEntry.distinct("wallet", refs);
  await LedgerEntry.deleteMany(refs);
  for (const wallet of wallets) await Wallet.updateOne({ _id: wallet }, await rebuild(wallet));
  await Review.deleteMany({ package: { $in: oldPackages } });
  await Package.deleteMany({ _id: { $in: oldPackages } });
  await Order.deleteMany({ _id: { $in: oldOrders } });
  const oldQuestions = await Question.find({
    user: { $in: buyerIds },
    text: { $in: questionTexts },
  }).distinct("_id");
  await Answer.deleteMany({ question: { $in: oldQuestions } });
  await Question.deleteMany({ _id: { $in: oldQuestions } });

  // What can be bought: every live product's offers, Karimi Tech's aside.
  const karimi = await Store.findOne({ slug: slugify("Karimi Tech") }).orFail();
  const stores = await Store.find({ _id: { $ne: karimi._id } });
  const storeById = new Map(stores.map((s) => [String(s._id), s]));
  const offers = await Offer.find({
    store: { $in: stores.map((s) => s._id) },
    paused: { $ne: true },
  });
  const variants = await Variant.find({ _id: { $in: offers.map((o) => o.variant) } });
  const variantById = new Map(variants.map((v) => [String(v._id), v]));
  const products = await Product.find({
    _id: { $in: variants.map((v) => v.product) },
    status: "live",
  });
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const categories = await Category.find();
  const categoryById = new Map(categories.map((c) => [String(c._id), c]));
  const types = await ProductType.find();
  const typeById = new Map(types.map((ty) => [String(ty._id), ty]));
  const karimiProducts = new Set(
    (await Offer.find({ store: karimi._id }).distinct("variant")).map(String),
  );

  /** The department of a product, or its section for electronics. */
  const kindOf = (product: (typeof products)[number]): Kind => {
    const chain = [];
    for (let c = categoryById.get(String(product.category)); c;) {
      chain.unshift(c.slug);
      c = c.parent ? categoryById.get(String(c.parent)) : undefined;
    }
    return (
      chain[0] === "electronics" && ELECTRONICS.includes(chain[1]!) ? chain[1] : chain[0]
    ) as Kind;
  };

  const lines = offers.flatMap((offer) => {
    const variant = variantById.get(String(offer.variant));
    const product = variant && productById.get(String(variant.product));
    const store = storeById.get(String(offer.store));
    if (!variant || !product || !store || !(kindOf(product) in REVIEWS)) return [];
    const category = categoryById.get(String(product.category));
    const type = category && typeById.get(String(category.productType));
    const axes = variant.axes as Record<string, string>;
    const options = (type ? visibleFields(type) : []).flatMap(({ key, label, choices }) => {
      const choice = choices?.find((c) => c.key === axes[key]);
      return choice ? [{ label: inLocale(label, "en"), value: inLocale(choice.label, "en") }] : [];
    });
    return [{ offer, variant, product, store, options, weight: 0 }];
  });
  // Popular products sell more, whoever sells them; then the sales spread over the stores that
  // offer the product (Dukan offers nearly all of them), used offers a little less.
  const offersOf = new Map<string, number>();
  for (const l of lines)
    offersOf.set(String(l.product._id), (offersOf.get(String(l.product._id)) ?? 0) + 1);
  for (const l of lines) {
    const share = (STORE_WEIGHTS[l.store.slug ?? ""] ?? 1) / offersOf.get(String(l.product._id))!;
    l.weight =
      (Math.sqrt(l.product.soldCount ?? 0) + 4) * share * (l.offer.condition === "used" ? 0.6 : 1);
  }
  type Line = (typeof lines)[number];

  const delivered: { pkg: InstanceType<typeof Package>; line: Line; deliveredDaysAgo: number }[] =
    [];
  for (const number of NUMBERS) {
    const buyer = pick(buyers);
    // Recent days are busier.
    const daysAgo = Math.floor(60 * random() ** 1.6);
    const placedAt = at(daysAgo, 8 + Math.floor(random() * 13));

    // One or two packages, each one store's one or two items.
    const chosen: Line[][] = [];
    for (let p = 0; p < (random() < 0.18 ? 2 : 1); p++) {
      const taken = chosen.map((items) => String(items[0]!.store._id));
      const first = weighted(
        lines.filter((l) => !taken.includes(String(l.store._id))),
        (l) => l.weight,
      );
      const items = [first];
      const same = lines.filter((l) => l.store._id.equals(first.store._id) && l !== first);
      if (random() < 0.15 && same.length) items.push(weighted(same, (l) => l.weight));
      chosen.push(items);
    }

    const drafts = chosen.map((items) => {
      const store = items[0]!.store;
      const rows = items.map((line) => ({ line, quantity: random() < 0.1 ? 2 : 1 }));
      const itemsTotalCents = rows.reduce((s, x) => s + x.line.offer.priceCents * x.quantity, 0);
      const commissionPercent = store.isPlatform ? 100 : 5;
      return {
        store,
        rows,
        itemsTotalCents,
        shippingCents: itemsTotalCents >= 5000 ? 0 : 499,
        commissionPercent,
        commissionCents: Math.round((itemsTotalCents * commissionPercent) / 100),
      };
    });
    const itemsTotalCents = drafts.reduce((s, d) => s + d.itemsTotalCents, 0);
    const shippingCents = drafts.reduce((s, d) => s + d.shippingCents, 0);
    const order = await Order.create({
      number,
      user: buyer.id,
      address: { fullName: buyer.name, city: buyer.city, country: "Iraq" },
      itemsTotalCents,
      shippingCents,
      totalCents: itemsTotalCents + shippingCents,
      walletCents: 0,
      cardCents: itemsTotalCents + shippingCents,
      createdAt: placedAt,
    });

    for (const draft of drafts) {
      // Where a package of that age stands; a few are cancelled or come back.
      let status: PackageStatus =
        daysAgo === 0 ? "paid" : daysAgo === 1 ? "checking" : daysAgo < 5 ? "sending" : "delivered";
      const roll = random();
      if (daysAgo >= 1 && roll < 0.05) status = "cancelled";
      else if (status === "delivered" && daysAgo >= 12 && roll < 0.09) status = "returned";
      const deliveredDaysAgo = daysAgo - 2 - Math.floor(random() * 3);
      const deliveredAt =
        status === "delivered" || status === "returned"
          ? at(Math.max(0, deliveredDaysAgo), 15)
          : undefined;
      const availableAt = deliveredAt && new Date(deliveredAt.getTime() + RETURN_DAYS * DAY);
      const released = status === "delivered" && availableAt && availableAt <= new Date();
      const steps: PackageStatus[] =
        status === "cancelled"
          ? ["paid", "cancelled"]
          : status === "returned"
            ? ["paid", "checking", "sending", "delivered", "return_requested", "returned"]
            : (["paid", "checking", "sending", "delivered"].slice(
                0,
                ["paid", "checking", "sending", "delivered"].indexOf(status) + 1,
              ) as PackageStatus[]);
      const returnAt = deliveredAt && new Date(deliveredAt.getTime() + 2 * DAY);

      const pkg = await Package.create({
        order: order._id,
        user: buyer.id,
        store: draft.store._id,
        storeSnapshot: {
          name: draft.store.name,
          slug: draft.store.slug,
          isPlatform: draft.store.isPlatform,
        },
        items: draft.rows.map(({ line, quantity }) => ({
          offer: line.offer._id,
          productSlug: line.product.slug,
          title: inLocale(line.product.title, "en"),
          image: line.variant.image ?? line.product.images[0],
          options: line.options,
          condition: line.offer.condition,
          grade: line.offer.grade,
          priceCents: line.offer.priceCents,
          quantity,
        })),
        itemsTotalCents: draft.itemsTotalCents,
        shippingCents: draft.shippingCents,
        discountShareCents: 0,
        commissionPercent: draft.commissionPercent,
        commissionCents: draft.commissionCents,
        status,
        history: steps.map((s, n) => ({
          status: s,
          at:
            s === "delivered"
              ? deliveredAt
              : s === "return_requested"
                ? returnAt
                : s === "returned"
                  ? new Date(returnAt!.getTime() + DAY)
                  : new Date(placedAt.getTime() + n * HOUR),
        })),
        deliveredAt,
        returnRequest:
          status === "returned"
            ? {
                reason: pick(["changed_mind", "damaged"] as const),
                at: returnAt,
                status: "refunded",
                history: [
                  { status: "pending", at: returnAt },
                  { status: "refunded", at: new Date(returnAt!.getTime() + DAY) },
                ],
              }
            : undefined,
        earningAvailableAt: status === "delivered" ? availableAt : undefined,
        earningReleasedAt: released ? availableAt : undefined,
        createdAt: placedAt,
      });

      // The money of a placed order; a cancelled or returned package's was paid back.
      if (status !== "cancelled" && status !== "returned") {
        const ref = { kind: "package" as const, id: String(pkg._id) };
        const platform = { kind: "platform" as const };
        const seller = { kind: "seller" as const, owner: draft.store._id };
        const earning = earningCents(draft);
        const postings: Posting[] = draft.store.isPlatform
          ? [{ wallet: platform, type: "seller_earning", amountCents: draft.shippingCents, ref }]
          : [
              {
                wallet: seller,
                type: "seller_earning",
                bucket: "pending",
                amountCents: earning,
                ref,
              },
              ...(released
                ? [
                    {
                      wallet: seller,
                      type: "seller_earning" as const,
                      bucket: "pending" as const,
                      amountCents: -earning,
                      ref,
                    },
                    { wallet: seller, type: "seller_earning" as const, amountCents: earning, ref },
                  ]
                : []),
            ];
        postings.push({
          wallet: platform,
          type: "commission",
          amountCents: draft.commissionCents,
          ref,
        });
        await post(postings.filter((p) => p.amountCents !== 0));
      }
      if (status === "delivered") {
        delivered.push({
          pkg,
          line: draft.rows[0]!.line,
          deliveredDaysAgo: Math.max(0, deliveredDaysAgo),
        });
      }
    }
  }

  // Reviews of about half the delivered packages, one per buyer and product.
  const reviewed = new Set<string>();
  for (const { pkg, line, deliveredDaysAgo } of delivered) {
    const key = `${pkg.user}:${line.product._id}`;
    if (random() >= 0.55 || reviewed.has(key)) continue;
    reviewed.add(key);
    const stars = weighted([5, 4, 3, 2, 1], (s) => ({ 5: 55, 4: 28, 3: 9, 2: 5, 1: 3 })[s]!);
    const pool = REVIEWS[kindOf(line.product)];
    const fields = pick(stars >= 4 ? pool.good : stars === 3 ? pool.mixed : pool.poor);
    const createdAt = at(Math.max(0, deliveredDaysAgo - 1 - Math.floor(random() * 4)), 19);
    await Review.create({
      ...fields,
      stars,
      user: pkg.user,
      product: line.product._id,
      package: pkg._id,
      offer: line.offer._id,
      variant: line.variant._id,
      options: line.options,
      store: line.store._id,
      storeSnapshot: { name: line.store.name, slug: line.store.slug },
      condition: line.offer.condition,
      grade: line.offer.grade,
      recommend: stars >= 4,
      likes: Math.floor(random() ** 2 * 40),
      dislikes: Math.floor(random() ** 3 * 4),
      reply:
        stars <= 3 && random() < 0.6
          ? {
              text: { ...pick(REPLIES), source: "en" },
              at: new Date(createdAt.getTime() + 5 * HOUR),
            }
          : undefined,
      // Seeded rating totals already count reviews like these, so they are not tallied.
      createdAt,
    });
  }

  // Questions on the 30 best-selling products (Karimi Tech's aside: its panel has its own).
  const sold = new Map<string, number>();
  for (const { line } of delivered) {
    const id = String(line.product._id);
    sold.set(id, (sold.get(id) ?? 0) + 1);
  }
  const top = [...sold.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => productById.get(id)!)
    .filter(
      (p) => !variants.some((v) => v.product.equals(p._id) && karimiProducts.has(String(v._id))),
    )
    .slice(0, 30);
  for (const product of top) {
    const pool = QUESTIONS[kindOf(product)];
    const asked = new Set<string>();
    for (let n = 0; n < (random() < 0.4 ? 2 : 1); n++) {
      const [text, answer] = pick(pool);
      if (asked.has(text)) continue;
      asked.add(text);
      const daysAgo = 1 + Math.floor(random() * 50);
      const question = await Question.create({
        user: pick(buyers).id,
        product: product._id,
        text,
        likes: Math.floor(random() ** 2 * 25),
        createdAt: at(daysAgo, 11),
      });
      if (random() >= 0.8) continue; // waits for an answer
      // A store that sells it answers; sometimes a buyer who has it does.
      const owners = lines.filter((l) => l.product._id.equals(product._id) && l.store.owner);
      const buyerWhoHasIt = delivered.find((d) => d.line.product._id.equals(product._id))?.pkg.user;
      const byBuyer = buyerWhoHasIt && (random() < 0.3 || !owners.length);
      await Answer.create({
        question: question._id,
        user: byBuyer ? buyerWhoHasIt : pick(owners).store.owner!,
        text: answer,
        badge: byBuyer ? "verified_buyer" : "seller",
        likes: Math.floor(random() ** 2 * 18),
        createdAt: at(Math.max(0, daysAgo - 1), 14),
      });
    }
  }

  return { orders: NUMBERS.length, delivered: delivered.length, reviews: reviewed.size };
}
