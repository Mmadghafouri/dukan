import type { Types } from "mongoose";
import { inLocale } from "../../lib/translated.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import type { Locale } from "../users/user.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { byBestOffer, listProducts, loadCatalog, NO_FILTERS } from "./product-list.js";
import { ProductType, visibleFields } from "./product-type.model.js";
import { Product } from "./product.model.js";
import { Variant } from "./variant.model.js";

const SIMILAR = 5;

/** In-stock best sellers of the nearest category, filled up from the categories above it. */
async function similarProducts(slug: string, categorySlugs: string[], locale: Locale) {
  type Card = Awaited<ReturnType<typeof listProducts>>["products"][number];
  const found = new Map<string, Card>();
  // One level at a time: the nearest category usually fills all five, and each level is a
  // full pass over the catalog. The first level joins the read openProduct started early.
  for (const category of categorySlugs) {
    if (found.size >= SIMILAR) break;
    const { products } = await listProducts(
      { ...NO_FILTERS, category, inStock: "true", sort: "best_selling" },
      locale,
    );
    for (const card of products) {
      if (card.slug !== slug && !found.has(card.slug)) found.set(card.slug, card);
    }
  }
  return [...found.values()].slice(0, SIMILAR);
}

/** Everything the product page shows for a live product, or null. Counts one view. */
export async function openProduct(slug: string, locale: Locale) {
  // Similar products need the catalog, not this product: start reading it now (errors reach
  // similarProducts; this copy only keeps a missing product from leaving one unhandled)
  loadCatalog().catch(() => {});
  const product = await Product.findOneAndUpdate(
    { slug, status: "live" },
    { $inc: { viewCount: 1 } },
    { timestamps: false },
  ).lean();
  if (!product) return null;

  // Types and stores are small whole collections, read now rather than one round trip later
  // shortcut: all stores are read; select by the offers' stores once there are hundreds.
  const [brand, categories, variants, types, stores] = await Promise.all([
    Brand.findById(product.brand).orFail().lean(),
    Category.find().lean(),
    Variant.find({ product: product._id }).sort({ _id: 1 }).lean(),
    ProductType.find().lean(),
    Store.find().lean(),
  ]);
  const categoryById = new Map(categories.map((c) => [String(c._id), c]));
  const pathTo = (id?: Types.ObjectId | null): typeof categories => {
    const category = categoryById.get(String(id));
    return category ? [...pathTo(category.parent), category] : [];
  };
  const path = pathTo(product.category);

  const typeId = String(path.at(-1)?.productType);
  const type = types.find((t) => String(t._id) === typeId);
  if (!type) throw new Error(`Product type ${typeId} not found`);
  const [offers, similar] = await Promise.all([
    Offer.find({ variant: { $in: variants.map((v) => v._id) }, paused: false }).lean(),
    similarProducts(slug, path.map((c) => c.slug).reverse(), locale),
  ]);
  const storeById = new Map(stores.map((s) => [String(s._id), s]));

  const offersOf = (variant: Types.ObjectId, condition: "new" | "used") =>
    offers
      .filter((o) => o.condition === condition && o.variant.equals(variant))
      .flatMap((offer) => {
        const store = storeById.get(String(offer.store));
        return store ? [{ ...offer, store }] : [];
      })
      .sort(byBestOffer)
      .map(({ store, ...offer }, i) => ({
        id: String(offer._id),
        best: i === 0 && offer.stock > 0,
        grade: offer.grade ?? undefined,
        priceCents: offer.priceCents,
        compareAtCents: offer.compareAtCents ?? undefined,
        stock: offer.stock,
        handlingDays: offer.handlingDays,
        warrantyMonths: offer.warrantyMonths,
        photos: offer.photos,
        note: offer.note ? inLocale(offer.note, locale) : undefined,
        store: {
          slug: store.slug ?? "",
          name: store.name,
          logo: store.logo ?? undefined,
          rating: store.rating,
          happyPercent: store.happyPercent,
        },
      }));

  const fields = visibleFields(type);
  const axesOf = (variant: { axes: unknown }) => variant.axes as Record<string, string>;
  const isPicked = (key: string) => variants.some((v) => axesOf(v)[key] !== undefined);
  const values = product.values as Record<string, unknown>;

  return {
    slug,
    title: inLocale(product.title, locale),
    description: product.description ? inLocale(product.description, locale) : undefined,
    images: product.images,
    brand: { slug: brand.slug, name: brand.name },
    categories: path.map((c) => ({ slug: c.slug, name: inLocale(c.name, locale) })),
    rating: product.rating,
    ratingCount: product.ratingCount,
    soldCount: product.soldCount,
    axes: fields
      .filter(({ key }) => isPicked(key))
      .map(({ key, label, choices }) => ({
        key,
        label: inLocale(label, locale),
        options: (choices ?? [])
          .filter((choice) => variants.some((v) => axesOf(v)[key] === choice.key))
          .map((choice) => ({ value: choice.key, label: inLocale(choice.label, locale) })),
      })),
    variants: variants.map((variant) => ({
      id: String(variant._id),
      axes: axesOf(variant),
      image: variant.image ?? undefined,
      new: offersOf(variant._id, "new"),
      used: offersOf(variant._id, "used"),
    })),
    specs: fields.flatMap(({ key, label, unit, choices }) => {
      const raw = values[key];
      if (raw == null || isPicked(key)) return [];
      const choice = choices?.find((c) => c.key === raw);
      const text = choice?.label ?? raw;
      return {
        key,
        label: inLocale(label, locale),
        value:
          typeof text === "number"
            ? text
            : typeof text === "object"
              ? inLocale(text, locale)
              : String(text),
        unit: unit ?? undefined,
      };
    }),
    similar,
  };
}
