import type { Types } from "mongoose";
import { slugify } from "../lib/slug.js";
import { Brand } from "../modules/catalog/brand.model.js";
import { Category } from "../modules/catalog/category.model.js";
import { seedPriceHistory } from "../modules/catalog/price-history.js";
import { Product } from "../modules/catalog/product.model.js";
import { ProductType } from "../modules/catalog/product-type.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import {
  CATEGORIES,
  COLOURS,
  GRADE_NOTES,
  STORES,
  TYPES,
  type StoreKey,
  type StoreSeed,
} from "./catalog-data.js";
import { drawing } from "./drawing.js";
import { photoOf } from "./photos.js";
import { PRODUCTS, type ProductSeed } from "./products-data.js";
import { REAL_PRODUCTS } from "./products-real.js";

const ALL_PRODUCTS = [...PRODUCTS, ...REAL_PRODUCTS];

/**
 * `count` ratings spread over one to five stars so they average `rating` (4.1 to 4.9 in the seed):
 * 1%, 1% and 3% for one to three stars when there is room, the rest on four and five stars.
 * `shares` (percents, one star first) is used instead when given.
 */
export function starCounts(rating: number, count: number, shares?: number[]) {
  const tail = rating <= 4.87 ? [0.01, 0.01, 0.03] : [0, 0, 0];
  const tailShare = tail[0]! + tail[1]! + tail[2]!;
  const five = rating - 4 * (1 - tailShare) - (tail[0]! + 2 * tail[1]! + 3 * tail[2]!);
  const split = shares?.map((p) => p / 100) ?? [...tail, 1 - tailShare - five, five];
  const counts = split.slice(0, 4).map((share) => Math.round(share * count));
  return [...counts, count - counts.reduce((a, n) => a + n, 0)];
}

// Documents are saved one by one, not with updateOne, so the models' own checks run on the seed.

async function seedStores() {
  const ids = {} as Record<StoreKey, Types.ObjectId>;
  for (const [key, { owner: email, ...seed }] of Object.entries(STORES) as [
    StoreKey,
    StoreSeed,
  ][]) {
    const owner = email && (await User.findOne({ email }).orFail())._id;
    const {
      name,
      city,
      description,
      startedAt,
      rating,
      ratingCount,
      happyPercent,
      soldCount,
      replyHours,
      starShares,
      cancelPercent,
    } = seed;
    const fields = {
      name,
      city,
      description,
      startedAt,
      rating,
      ratingCount,
      happyPercent,
      stars: starCounts(rating, ratingCount, starShares),
      recommendYes: Math.round((ratingCount * happyPercent) / 100),
      recommendCount: ratingCount,
      cancelPercent,
      soldCount,
      replyHours,
    };
    const which = owner ? { owner } : { isPlatform: true };
    const store = (await Store.findOne(which)) ?? new Store(which);
    ids[key as StoreKey] = (await store.set(fields).save())._id;
  }
  return ids;
}

async function seedCategories() {
  const types = new Map<string, Types.ObjectId>();
  for (const { name, fields } of TYPES) {
    const type = (await ProductType.findOne({ name })) ?? new ProductType({ name });
    types.set(name, (await type.set({ fields }).save())._id);
  }
  const ids = new Map<string, Types.ObjectId>();
  const add = async (list: typeof CATEGORIES, parent?: Types.ObjectId) => {
    // In order: the category tree lists the oldest first.
    for (const { slug, name, icon, type = "General", children = [] } of list) {
      const category = (await Category.findOne({ slug })) ?? new Category({ slug });
      category.set({ name, icon, parent, productType: types.get(type) });
      ids.set(slug, (await category.save())._id);
      await add(children, category._id);
    }
  };
  await add(CATEGORIES);
  return ids;
}

async function seedBrands(categories: Map<string, Types.ObjectId>) {
  const ids = new Map<string, Types.ObjectId>();
  for (const name of new Set(ALL_PRODUCTS.map((p) => p.brand))) {
    const slug = slugify(name);
    const own = new Set(ALL_PRODUCTS.filter((p) => p.brand === name).map((p) => p.category));
    const brand = (await Brand.findOne({ slug })) ?? new Brand({ slug });
    brand.set({ name, categories: [...own].map((category) => categories.get(category)) });
    ids.set(name, (await brand.save())._id);
  }
  return ids;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

async function seedProduct(
  seed: ProductSeed,
  refs: { brand?: Types.ObjectId; category?: Types.ObjectId; createdBy: Types.ObjectId },
  createdAt: Date,
  stores: Record<StoreKey, Types.ObjectId>,
) {
  const slug = slugify(seed.title.en);
  const picture = (colour = seed.offers[0]!.axes.colour) => {
    const c = colour ?? seed.colour ?? "graphite";
    const photo = seed.photo && `/products/${seed.photo}.webp`;
    return photo ?? photoOf(slug) ?? drawing(seed.shape, COLOURS[c].hex);
  };
  const [rating, ratingCount, soldCount = ratingCount * 5] = seed.rating;
  const stars = starCounts(rating, ratingCount);

  const product = (await Product.findOne({ slug })) ?? new Product({ slug });
  product.set({
    ...refs,
    title: seed.title,
    description: seed.description,
    images: [...new Set(seed.offers.map((o) => picture(o.axes.colour)))],
    values: seed.values,
    status: "live",
    rating,
    ratingCount,
    stars,
    // Five-star raters recommend it, and about two in three four-star raters (89% for the iPhone 16 Pro).
    recommendYes: Math.round(stars[4]! + 0.65 * stars[3]!),
    recommendCount: ratingCount,
    soldCount,
    // Views per sale differ, so "most viewed" is not the same list as "best selling".
    viewCount: soldCount * (10 + (slug.length % 7)),
  });
  await product.save();
  // Mongoose keeps createdAt as first saved; each run moves it, so New arrivals stays current.
  await Product.collection.updateOne({ _id: product._id }, { $set: { createdAt } });

  for (const offer of seed.offers) {
    const sku = [slug, ...Object.values(offer.axes)].join("-").toUpperCase();
    const variant = (await Variant.findOne({ sku })) ?? new Variant({ sku });
    await variant
      .set({ product: product._id, axes: offer.axes, image: picture(offer.axes.colour) })
      .save();

    const which = {
      store: stores[offer.store],
      variant: variant._id,
      condition: offer.grade ? ("used" as const) : ("new" as const),
      ...(offer.grade && { grade: offer.grade }),
    };
    const doc = (await Offer.findOne(which)) ?? new Offer(which);
    doc.set({
      priceCents: offer.price * 100,
      compareAtCents: offer.was && offer.was * 100,
      stock: offer.stock ?? (offer.grade ? 1 : 10),
      handlingDays: STORES[offer.store].handlingDays,
      warrantyMonths: seed.warranty === false ? 0 : offer.grade ? 6 : 12,
      photos: offer.grade ? [picture(offer.axes.colour)] : [],
      note: offer.grade && (offer.note ?? GRADE_NOTES[offer.grade]),
      paused: false,
    });
    await doc.save();
  }
  await seedPriceHistory(product._id);
}

/**
 * Creates the demo stores, product types, categories, brands, products and offers, or puts them
 * back to their seed state. Safe to run twice; run seedAccounts first, for the store owners.
 */
export async function seedCatalog() {
  const createdBy = (await User.findOne({ isOwner: true }).orFail())._id;
  const stores = await seedStores();
  const categories = await seedCategories();
  const brands = await seedBrands(categories);
  // At the same time, because one by one takes minutes against Atlas. Creation dates count back
  // from today's midnight (UTC): a second run that day gives the same dates, and the nightly reset
  // keeps "added today, this week, this month" filled. The real products are about four months
  // old, one hour apart; the frames' products spread over the last 30 days, the last one newest,
  // so the New arrivals of the Home frame stay the newest.
  const midnight = Date.now() - (Date.now() % DAY);
  const spread = (30 * DAY) / PRODUCTS.length;
  const dated = [
    ...REAL_PRODUCTS.map((seed, i) => [seed, new Date(midnight - 120 * DAY + i * HOUR)] as const),
    ...PRODUCTS.map(
      (seed, i) =>
        [seed, new Date(midnight - Math.round((PRODUCTS.length - 1 - i) * spread))] as const,
    ),
  ];
  await Promise.all(
    dated.map(([seed, createdAt]) =>
      seedProduct(
        seed,
        { brand: brands.get(seed.brand), category: categories.get(seed.category), createdBy },
        createdAt,
        stores,
      ),
    ),
  );
}
