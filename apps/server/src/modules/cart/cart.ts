import type { Types } from "mongoose";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { Category } from "../catalog/category.model.js";
import { ProductType, visibleFields } from "../catalog/product-type.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { loadSettings } from "../settings/settings.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import type { Locale } from "../users/user.model.js";
import { Cart, type CartDoc } from "./cart.model.js";

// Keeps one cart document small; far more than any real basket.
export const MAX_LINES = 50;

export const findCart = async (user: Types.ObjectId) =>
  (await Cart.findOne({ user })) ?? new Cart({ user, items: [] });

/** The offer, if it can go in a cart now: live product, not paused, in stock. */
async function buyableOffer(id: Types.ObjectId | string) {
  const offer = await Offer.findById(id).lean();
  const variant = offer && (await Variant.findById(offer.variant).lean());
  const live = variant && (await Product.exists({ _id: variant.product, status: "live" }));
  if (!offer || !live) throw new HttpError(404, "not_found", "This offer is not for sale");
  if (offer.paused || offer.stock < 1) {
    throw new HttpError(409, "sold_out", "This offer is sold out");
  }
  return offer;
}

/** Adds to the line of this offer (moving it back from Saved for later), capped by stock. */
export async function addItem(cart: CartDoc, offerId: string, quantity: number) {
  const offer = await buyableOffer(offerId);
  const line = cart.items.find((item) => item.offer.equals(offer._id));
  if (line) {
    line.quantity = Math.min(line.quantity + quantity, offer.stock);
    line.seenPriceCents = offer.priceCents;
    line.savedForLater = false;
    return;
  }
  if (cart.items.length >= MAX_LINES) {
    throw new HttpError(409, "cart_full", `A cart holds at most ${MAX_LINES} items`);
  }
  cart.items.push({
    offer: offer._id,
    quantity: Math.min(quantity, offer.stock),
    seenPriceCents: offer.priceCents,
  });
}

/** Sets a line's quantity, capped by stock. */
export async function setQuantity(line: CartDoc["items"][number], quantity: number) {
  const offer = await buyableOffer(line.offer);
  line.quantity = Math.min(quantity, offer.stock);
  line.seenPriceCents = offer.priceCents;
}

/** Runs the query, or answers no documents without a round trip when there is nothing to ask. */
const unless = <T>(skip: boolean, query: () => PromiseLike<T[]>): PromiseLike<T[]> | T[] =>
  skip ? [] : query();

/** The cart as the Cart page shows it: lines by store with shipping, and Saved for later. */
export async function cartView(cart: CartDoc, locale: Locale) {
  // Each await is a round trip to the database, so only what depends on an answer waits for
  // it: settings and the small whole collections load beside the offers, and an empty cart
  // (every visitor's first page) asks for nothing but the settings.
  const empty = cart.items.length === 0;
  const [settings, offers, categories, types] = await Promise.all([
    loadSettings(),
    unless(empty, () => Offer.find({ _id: { $in: cart.items.map((i) => i.offer) } }).lean()),
    unless(empty, () => Category.find().lean()),
    unless(empty, () => ProductType.find().lean()),
  ]);
  const [variants, stores] = await Promise.all([
    unless(!offers.length, () =>
      Variant.find({ _id: { $in: offers.map((o) => o.variant) } }).lean(),
    ),
    unless(!offers.length, () => Store.find({ _id: { $in: offers.map((o) => o.store) } }).lean()),
  ]);
  const products = await unless(!variants.length, () =>
    Product.find({ _id: { $in: variants.map((v) => v.product) } }).lean(),
  );
  const byId = <T extends { _id: unknown }>(docs: T[]) =>
    new Map(docs.map((doc) => [String(doc._id), doc]));
  const [offerById, variantById, productById, storeById, categoryById, typeById] = [
    byId(offers),
    byId(variants),
    byId(products),
    byId(stores),
    byId(categories),
    byId(types),
  ];

  // A line whose offer, product or store was deleted is left out.
  const lines = cart.items.flatMap((item) => {
    const offer = offerById.get(String(item.offer));
    const variant = offer && variantById.get(String(offer.variant));
    const product = variant && productById.get(String(variant.product));
    const store = offer && storeById.get(String(offer.store));
    if (!offer || !variant || !product || !store) return [];

    const type = typeById.get(String(categoryById.get(String(product.category))?.productType));
    const axes = variant.axes as Record<string, string>;
    const options = (type ? visibleFields(type) : []).flatMap(({ key, label, choices }) => {
      const choice = choices?.find((c) => c.key === axes[key]);
      return choice
        ? [{ label: inLocale(label, locale), value: inLocale(choice.label, locale) }]
        : [];
    });
    const available = product.status === "live" && !offer.paused && offer.stock > 0;
    return {
      store,
      savedForLater: item.savedForLater,
      line: {
        offerId: String(offer._id),
        productSlug: product.slug,
        title: inLocale(product.title, locale),
        storeName: store.name,
        image: variant.image ?? product.images[0],
        options,
        condition: offer.condition,
        grade: offer.grade ?? undefined,
        priceCents: offer.priceCents,
        compareAtCents: offer.compareAtCents ?? undefined,
        stock: offer.stock,
        handlingDays: offer.handlingDays,
        quantity: item.quantity,
        available,
        priceWasCents: item.seenPriceCents !== offer.priceCents ? item.seenPriceCents : undefined,
        stockShort: available && item.quantity > offer.stock,
      },
    };
  });

  type Line = (typeof lines)[number];
  const inCart = lines.filter((l) => !l.savedForLater);
  // One package per store, in the order its first line was added.
  const packages = new Map<string, { store: Line["store"]; items: Line["line"][] }>();
  for (const { store, line } of inCart) {
    const key = String(store._id);
    if (!packages.has(key)) packages.set(key, { store, items: [] });
    packages.get(key)!.items.push(line);
  }

  const shaped = [...packages.values()].map(({ store, items }) => {
    const itemsTotalCents = items
      .filter((i) => i.available)
      .reduce((sum, i) => sum + i.priceCents * i.quantity, 0);
    const shippingCents =
      itemsTotalCents === 0 || itemsTotalCents >= settings.freeShippingFromCents
        ? 0
        : settings.shippingFeeCents;
    return {
      store: {
        slug: store.slug ?? "",
        name: store.name,
        logo: store.logo ?? undefined,
        rating: store.rating,
      },
      items,
      itemsTotalCents,
      shippingCents,
      totalCents: itemsTotalCents + shippingCents,
    };
  });
  const sum = (key: "itemsTotalCents" | "shippingCents" | "totalCents") =>
    shaped.reduce((total, p) => total + p[key], 0);

  return {
    packages: shaped,
    saved: lines.filter((l) => l.savedForLater).map((l) => l.line),
    // Sold-out lines stay listed but leave the badge, like they leave the totals
    count: inCart.reduce((n, l) => n + (l.line.available ? l.line.quantity : 0), 0),
    itemsTotalCents: sum("itemsTotalCents"),
    shippingCents: sum("shippingCents"),
    totalCents: sum("totalCents"),
    freeShippingFromCents: settings.freeShippingFromCents,
  };
}
