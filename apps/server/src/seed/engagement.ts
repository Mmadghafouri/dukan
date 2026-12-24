import type { Types } from "mongoose";
import { slugify } from "../lib/slug.js";
import { Product } from "../modules/catalog/product.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Order, Package } from "../modules/orders/order.model.js";
import { Answer, Question } from "../modules/questions/question.model.js";
import { Review } from "../modules/reviews/review.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { STORES, type StoreKey } from "./catalog-data.js";

const NOVA = "iphone-16-pro";
const days = (n: number) => new Date(Date.now() - n * 86_400_000);
const userId = async (email: string) => (await User.findOne({ email }).orFail())._id;

/**
 * A delivered past order of the iPhone 16 Pro (256 GB, Graphite) from one store, so its buyer is a
 * verified buyer. Fixed numbers below SA-10482: the order counter never hands them out again.
 */
async function deliveredIphone(
  number: string,
  user: Types.ObjectId,
  storeKey: StoreKey,
  grade: "like_new" | undefined,
  deliveredDaysAgo: number,
) {
  const store = await Store.findOne({ slug: slugify(STORES[storeKey].name) }).orFail();
  const variant = await Variant.findOne({ sku: "IPHONE-16-PRO-256GB-GRAPHITE" }).orFail();
  const offer = await Offer.findOne({
    store: store._id,
    variant: variant._id,
    condition: grade ? "used" : "new",
    ...(grade && { grade }),
  }).orFail();
  const deliveredAt = days(deliveredDaysAgo);
  const order = await Order.create({
    number,
    user,
    itemsTotalCents: offer.priceCents,
    shippingCents: 0,
    totalCents: offer.priceCents,
    walletCents: 0,
    cardCents: offer.priceCents,
  });
  const pkg = await Package.create({
    order: order._id,
    user,
    store: store._id,
    storeSnapshot: { name: store.name, slug: store.slug, isPlatform: store.isPlatform },
    items: [
      {
        offer: offer._id,
        productSlug: NOVA,
        title: "iPhone 16 Pro",
        image: variant.image,
        options: [
          { label: "Storage", value: "256 GB" },
          { label: "Colour", value: "Graphite" },
        ],
        condition: offer.condition,
        grade: offer.grade,
        priceCents: offer.priceCents,
        quantity: 1,
      },
    ],
    itemsTotalCents: offer.priceCents,
    shippingCents: 0,
    discountShareCents: 0,
    commissionPercent: 5,
    commissionCents: Math.round(offer.priceCents * 0.05),
    status: "delivered",
    history: [
      { status: "paid", at: days(deliveredDaysAgo + 3) },
      { status: "delivered", at: deliveredAt },
    ],
    deliveredAt,
  });
  return { pkg, offer, variant, store };
}

/**
 * The product page's reviews and questions for the iPhone 16 Pro (A v2 · Product page, M-Product),
 * by the demo buyers (owner, 23 Dec 2026). The seeded rating totals already count these reviews,
 * so they are not tallied again. Safe to run twice; needs seedAccounts and seedCatalog first. The
 * nightly reset removes them with the seeded accounts' orders and runs this again.
 */
export async function seedEngagement() {
  const [omar, lena, ali, daniel, lana] = await Promise.all([
    userId("omar.rahimi@example.com"),
    userId("lena.mansour@example.com"),
    userId("ali.hassan@example.com"),
    userId("daniel.petros@example.com"),
    userId("secondlife@example.com"),
  ]);
  const product = await Product.findOne({ slug: NOVA }).orFail();

  // Back to a clean slate: the previous run's orders, reviews, questions and answers.
  const numbers = ["SA-10301", "SA-10302"];
  const old = await Order.find({ number: { $in: numbers } }).distinct("_id");
  await Package.deleteMany({ order: { $in: old } });
  await Order.deleteMany({ _id: { $in: old } });
  const asked = await Question.find({ user: { $in: [lena, ali] }, product: product._id }).distinct(
    "_id",
  );
  await Answer.deleteMany({ question: { $in: asked } });
  await Question.deleteMany({ _id: { $in: asked } });
  await Review.deleteMany({ user: { $in: [omar, daniel] }, product: product._id });

  const review = async (
    user: Types.ObjectId,
    line: Awaited<ReturnType<typeof deliveredIphone>>,
    fields: { stars: number; title: string; text: string; pros: string[]; cons: string[] },
    likes: number,
    dislikes: number,
    daysAgo: number,
  ) => {
    const { pkg, offer, variant, store } = line;
    const item = pkg.items[0]!;
    await Review.create({
      ...fields,
      user,
      product: product._id,
      package: pkg._id,
      offer: offer._id,
      variant: variant._id,
      options: item.options,
      store: store._id,
      storeSnapshot: { name: store.name, slug: store.slug },
      condition: offer.condition,
      grade: offer.grade,
      recommend: true,
      likes,
      dislikes,
      createdAt: days(daysAgo),
    });
  };

  await review(
    daniel,
    await deliveredIphone("SA-10301", daniel, "techhaus", undefined, 5),
    {
      stars: 5,
      title: "Best camera I have had",
      text: "Photos at night are sharp and the zoom is genuinely useful. Battery lasts a full day with heavy use.",
      pros: ["Camera", "battery"],
      cons: ["Gets warm when charging"],
    },
    128,
    4,
    2,
  );
  await review(
    omar,
    await deliveredIphone("SA-10302", omar, "dukan", "like_new", 10),
    {
      stars: 4,
      title: "Great phone, used one was spotless",
      text: "Bought the used one to save money. No scratches, battery health at 98%. Box was not original.",
      pros: ["Price", "condition"],
      cons: ["No original box"],
    },
    64,
    2,
    7,
  );

  const charger = await Question.create({
    user: lena,
    product: product._id,
    text: "Does the used version come with a charger?",
    likes: 21,
    createdAt: days(12),
  });
  // SecondLife sells the iPhone used: its owner answers as the Seller.
  await Answer.create({
    question: charger._id,
    user: lana,
    text: "Yes, every used phone from us ships with a new 45 W charger and cable.",
    badge: "seller",
    likes: 18,
    createdAt: days(11),
  });
  const zoom = await Question.create({
    user: ali,
    product: product._id,
    text: "Is the 5x zoom usable for video?",
    likes: 14,
    createdAt: days(4),
  });
  await Answer.create({
    question: zoom._id,
    user: daniel,
    text: "Yes, up to 4K at 30 fps. It is stable enough for concerts without a tripod.",
    badge: "verified_buyer",
    likes: 11,
    dislikes: 1,
    createdAt: days(3),
  });
}
