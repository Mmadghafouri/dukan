import type { Types } from "mongoose";
import { catalogVersion } from "../../lib/catalog-cache.js";
import { inLocale } from "../../lib/translated.js";
import { CONDITIONS, GRADES, Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import type { Locale } from "../users/user.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { FIELD_KINDS, ProductType, visibleFields } from "./product-type.model.js";
import { Product } from "./product.model.js";
import { loadSales, SALES_WINDOWS, type SalesWindow } from "./sales.js";
import { Variant } from "./variant.model.js";

export const SORTS = [
  "relevance",
  "newest",
  "best_selling",
  "most_viewed",
  "price_asc",
  "price_desc",
  "top_rated",
] as const;
/** "used" is every grade; a grade is a used offer in that state. */
export const CONDITION_FILTERS = [...CONDITIONS, ...GRADES] as const;
/** Deals: at least this many percent off the compare-at price. */
export const DISCOUNT_STEPS = [10, 20, 25] as const;
/** New arrivals: created in the last this many days. */
export const ADDED_WINDOWS = [1, 7, 30] as const;
const PAGE_SIZE = 12;
const DAY = 86_400_000;

export type ProductFilters = {
  category?: string;
  brand: string[];
  store: string[];
  condition: string[];
  /** "key:value", or "key:min-max" for a number field. */
  field: string[];
  minPriceCents?: number;
  maxPriceCents?: number;
  rating?: number;
  inStock?: "true";
  discount?: "true";
  minDiscount?: (typeof DISCOUNT_STEPS)[number];
  addedWithin?: (typeof ADDED_WINDOWS)[number];
  /** Only products sold in that window; with best_selling, ranked by its units. */
  soldWithin?: SalesWindow;
  sort: (typeof SORTS)[number];
  page: number;
};

/** Every live product, best-selling first. */
export const NO_FILTERS: ProductFilters = {
  brand: [],
  store: [],
  condition: [],
  field: [],
  sort: "relevance",
  page: 1,
};

type OfferRow = {
  _id: Types.ObjectId;
  variant: Types.ObjectId;
  condition: (typeof CONDITIONS)[number];
  grade?: (typeof GRADES)[number] | null;
  priceCents: number;
  compareAtCents?: number | null;
  stock: number;
  handlingDays: number;
  store: { slug?: string | null; name: string; rating: number; logo?: string | null };
};

const ONE_BATCH = 10_000;
const pick = (fields: string) => Object.fromEntries(fields.split(" ").map((f) => [f, 1]));

const readStores = () => Store.find().lean().exec();

/** Every live product, once per offer that is not paused, or once without an offer. */
async function loadRows(storesRead: ReturnType<typeof readStores>) {
  // shortcut: filters in memory, good for a few thousand products; then move to aggregation.
  // One batch each: the default first batch is 101 documents, and every further batch is
  // another round trip to the database (about 150 ms from the dev machine to Atlas)
  const [products, variants, offers, stores] = await Promise.all([
    // Only what the cards, filters and sorts read: every byte crosses the network on each read
    Product.find({ status: "live" })
      .select({
        ...pick(
          "slug title brand category model values rating ratingCount soldCount viewCount createdAt",
        ),
        images: { $slice: 1 },
      })
      .sort({ _id: 1 })
      .batchSize(ONE_BATCH)
      .lean(),
    Variant.find().select("product axes").batchSize(ONE_BATCH).lean(),
    Offer.find({ paused: false })
      .select("variant store condition grade priceCents compareAtCents stock handlingDays")
      .batchSize(ONE_BATCH)
      .lean(),
    storesRead,
  ]);
  const variantById = new Map(variants.map((v) => [String(v._id), v]));
  const storeById = new Map(stores.map((s) => [String(s._id), s]));
  const offersOf = new Map<string, { offer?: OfferRow; axes: Record<string, unknown> }[]>();
  for (const offer of offers) {
    const variant = variantById.get(String(offer.variant));
    const store = storeById.get(String(offer.store));
    if (!variant || !store) continue;
    const key = String(variant.product);
    const list = offersOf.get(key) ?? [];
    list.push({ offer: { ...offer, store }, axes: variant.axes as Record<string, unknown> });
    offersOf.set(key, list);
  }
  return products.flatMap((product) =>
    (offersOf.get(String(product._id)) ?? [{ axes: {} }]).map((rest) => ({ product, ...rest })),
  );
}
type Row = Awaited<ReturnType<typeof loadRows>>[number];

const readCatalog = () => {
  // Read once, used by the rows and by the product page
  const stores = readStores();
  return Promise.all([
    loadRows(stores),
    Category.find().sort({ _id: 1 }).lean(),
    Brand.find().sort({ name: 1 }).lean(),
    ProductType.find().lean(),
    stores,
  ]);
};
type Catalog = Awaited<ReturnType<typeof readCatalog>>;

// How long one read serves every request on this instance. Writes on this instance through any
// catalog model end it at once (lib/catalog-cache.ts); another instance's copy can lag this long.
const FRESH_MS = 30_000;
let kept: { version: number; at: number; catalog: Catalog } | null = null;
let loading: { version: number; read: Promise<Catalog> } | null = null;

/**
 * The whole catalog: one read is kept for 30 s, until any catalog write, and calls made while a
 * read is on its way share it. The answer is read-only: callers filter and copy, never change it.
 * Start it early (`void loadCatalog()`) to overlap it with other reads.
 */
export function loadCatalog(): Promise<Catalog> {
  const version = catalogVersion();
  if (kept?.version === version && Date.now() - kept.at < FRESH_MS) {
    return Promise.resolve(kept.catalog);
  }
  if (loading?.version !== version) {
    const at = Date.now();
    const read = readCatalog().then((catalog) => {
      // A write during the read may not be in it: serve it to its callers, but don't keep it
      if (catalogVersion() === version) kept = { version, at, catalog };
      return catalog;
    });
    loading = { version, read };
    read
      .finally(() => {
        if (loading?.read === read) loading = null;
      })
      .catch(() => {});
  }
  return loading.read;
}

/** Best offer first: in stock, new, lowest price, higher store rating, shorter handling time. */
export const byBestOffer = (a: OfferRow, b: OfferRow) =>
  Number(b.stock > 0) - Number(a.stock > 0) ||
  CONDITIONS.indexOf(a.condition) - CONDITIONS.indexOf(b.condition) ||
  a.priceCents - b.priceCents ||
  b.store.rating - a.store.rating ||
  a.handlingDays - b.handlingDays;

/** How many whole percent an offer is below its compare-at price; 0 without one. */
const percentOff = (offer?: OfferRow) =>
  offer?.compareAtCents && offer.compareAtCents > offer.priceCents
    ? Math.floor(((offer.compareAtCents - offer.priceCents) * 100) / offer.compareAtCents)
    : 0;

/** A product's card, from the offers that passed the filters. */
function toCard(rows: Row[]) {
  const offers = rows.flatMap((row) => row.offer ?? []).sort(byBestOffer);
  const inStock = offers.filter((offer) => offer.stock > 0);
  return {
    product: rows[0]!.product,
    best: offers[0],
    usedFromCents: inStock.find((offer) => offer.condition === "used")?.priceCents,
    sellerCount: new Set(inStock.map((offer) => offer.store.slug)).size,
  };
}
type Card = ReturnType<typeof toCard>;

// Products without an offer come last in both directions.
const byPrice = (direction: 1 | -1) => (a: Card, b: Card) =>
  Number(!a.best) - Number(!b.best) ||
  direction * ((a.best?.priceCents ?? 0) - (b.best?.priceCents ?? 0));
const bestSelling = (a: Card, b: Card) => b.product.soldCount - a.product.soldCount;
const ORDER: Record<(typeof SORTS)[number], (a: Card, b: Card) => number> = {
  // Without a search, the best match is what sells best.
  relevance: bestSelling,
  newest: (a, b) => b.product.createdAt.getTime() - a.product.createdAt.getTime(),
  best_selling: bestSelling,
  // Products saved before viewCount existed do not have it, and lean() adds no defaults.
  most_viewed: (a, b) => (b.product.viewCount ?? 0) - (a.product.viewCount ?? 0),
  price_asc: byPrice(1),
  price_desc: byPrice(-1),
  top_rated: (a, b) =>
    b.product.rating - a.product.rating || b.product.ratingCount - a.product.ratingCount,
};

type Choices = { picked: string[]; valuesOf: (row: Row) => string[] };
type FieldFilter = {
  key: string;
  label: string;
  kind: (typeof FIELD_KINDS)[number];
  unit?: string;
  options?: { value: string; label: string; count: number }[];
  range?: { min: number; max: number };
};
type Range = { min?: number; max?: number; valueOf: (row: Row) => number | undefined };

/**
 * One page of live products with the choices and counts of every filter. All offer filters must
 * hold for the same offer. A filter's own counts ignore that filter, so they say what picking
 * another of its choices would give. With `ids`, only those products are listed, and the best match
 * follows their order.
 */
export async function listProducts(
  query: ProductFilters,
  locale: Locale,
  ids?: Types.ObjectId[],
  pageSize = PAGE_SIZE,
) {
  const [allRows, categories, brands, types] = await loadCatalog();

  // Units sold, read only for the lists that show them: Best sellers and the deals' claimed bars.
  const productOf = new Map(
    allRows.flatMap(({ offer, product }) =>
      offer ? [[String(offer._id), String(product._id)]] : [],
    ),
  );
  const sales =
    query.soldWithin || query.discount || query.minDiscount
      ? await loadSales((offer) => productOf.get(offer))
      : undefined;
  const window = query.soldWithin ? sales?.window(query.soldWithin) : undefined;
  const placeOf = ({ product }: { product: Row["product"] }) =>
    window?.rank.get(String(product._id)) ?? Infinity;
  const unitsOf = (card: { product: Row["product"] }) =>
    window?.units.get(String(card.product._id)) ?? 0;

  const rank = ids && new Map(ids.map((id, i) => [String(id), i]));
  const rankOf = ({ product }: { product: Row["product"] }) => rank?.get(String(product._id)) ?? 0;
  const rows = rank ? allRows.filter((row) => rank.has(String(row.product._id))) : allRows;

  const categoryById = new Map(categories.map((c) => [String(c._id), c]));
  const brandById = new Map(brands.map((b) => [String(b._id), b]));
  /** The slugs of a product's category and of every category above it. */
  const categoryPath = (id: unknown): string[] => {
    const category = categoryById.get(String(id));
    return category ? [category.slug, ...categoryPath(category.parent)] : [];
  };

  // The filters of the category's product type; colour is the one that works across types.
  const category = categories.find((c) => c.slug === query.category);
  const fields = types
    .filter((type) => !category || String(type._id) === String(category.productType))
    .flatMap(visibleFields)
    .filter((field) => field.filter && (category || field.key === "colour"));
  const fieldKeys = [...new Set(fields.map((field) => field.key))];

  const now = Date.now();
  const rawValue = (row: Row, key: string): unknown =>
    row.axes[key] ?? (row.product.values as Record<string, unknown>)[key];
  // Text in four languages is one choice, known by its English.
  const textValue = (raw: unknown, language: Locale) =>
    typeof raw === "object" && raw ? inLocale(raw, language) : String(raw);

  const choices: Record<string, Choices> = {
    category: {
      picked: query.category === undefined ? [] : [query.category],
      valuesOf: ({ product }) => categoryPath(product.category),
    },
    brand: {
      picked: query.brand,
      valuesOf: ({ product }) => [brandById.get(String(product.brand))?.slug ?? ""],
    },
    store: { picked: query.store, valuesOf: ({ offer }) => [offer?.store.slug ?? ""] },
    condition: {
      picked: query.condition,
      valuesOf: ({ offer }) => (offer ? [offer.condition, offer.grade ?? ""] : []),
    },
    rating: {
      picked: query.rating ? [String(query.rating)] : [],
      valuesOf: ({ product }) =>
        [4, 3, 2, 1].filter((stars) => product.rating >= stars).map(String),
    },
    inStock: {
      picked: query.inStock ? ["true"] : [],
      valuesOf: ({ offer }) => [String(!!offer && offer.stock > 0)],
    },
    discount: {
      picked: query.discount ? ["true"] : [],
      valuesOf: ({ offer }) => [String(offer?.compareAtCents != null)],
    },
    minDiscount: {
      picked: query.minDiscount ? [String(query.minDiscount)] : [],
      valuesOf: ({ offer }) =>
        DISCOUNT_STEPS.filter((step) => percentOff(offer) >= step).map(String),
    },
    addedWithin: {
      picked: query.addedWithin ? [String(query.addedWithin)] : [],
      valuesOf: ({ product }) =>
        ADDED_WINDOWS.filter((days) => product.createdAt.getTime() >= now - days * DAY).map(String),
    },
  };
  if (sales) {
    choices.soldWithin = {
      picked: query.soldWithin ? [String(query.soldWithin)] : [],
      valuesOf: ({ product }) =>
        SALES_WINDOWS.filter((w) => sales.window(w).units.has(String(product._id))).map(String),
    };
  }
  const ranges: Record<string, Range> = {
    price: {
      min: query.minPriceCents,
      max: query.maxPriceCents,
      valueOf: ({ offer }) => offer?.priceCents,
    },
  };
  for (const key of fieldKeys) {
    const picked = query.field
      .filter((entry) => entry.startsWith(`${key}:`))
      .map((entry) => entry.slice(key.length + 1));
    if (fields.find((field) => field.key === key)?.kind === "number") {
      const [min, max] = (picked[0] ?? "").split("-").map((end) => (end ? Number(end) : undefined));
      const valueOf = (row: Row) => rawValue(row, key) as number | undefined;
      ranges[`field:${key}`] = { min, max, valueOf };
    } else {
      const valuesOf = (row: Row) => {
        const raw = rawValue(row, key);
        return raw == null ? [] : [textValue(raw, "en")];
      };
      choices[`field:${key}`] = { picked, valuesOf };
    }
  }

  const tests: { name: string; passes: (row: Row) => boolean }[] = [];
  for (const [name, { picked, valuesOf }] of Object.entries(choices)) {
    if (!picked.length) continue;
    tests.push({ name, passes: (row) => valuesOf(row).some((value) => picked.includes(value)) });
  }
  for (const [name, { min, max, valueOf }] of Object.entries(ranges)) {
    if (min === undefined && max === undefined) continue;
    const passes = (row: Row) => {
      const value = valueOf(row);
      return value !== undefined && value >= (min ?? -Infinity) && value <= (max ?? Infinity);
    };
    tests.push({ name, passes });
  }
  const matching = (except?: string) =>
    rows.filter((row) => tests.every(({ name, passes }) => name === except || passes(row)));

  /** How many products each value of a filter would show. */
  const counter = (name: string) => {
    const products = new Map<string, Set<string>>();
    for (const row of matching(name)) {
      for (const value of choices[name]!.valuesOf(row)) {
        const ids = products.get(value) ?? new Set();
        products.set(value, ids.add(String(row.product._id)));
      }
    }
    return (value: string) => products.get(value)?.size ?? 0;
  };
  const counts = <T extends string>(name: string, values: readonly T[]) => {
    const countOf = counter(name);
    return values.map((value) => ({ value, count: countOf(value) }));
  };
  /** The values that would show something, and the picked ones, so they can be unpicked. */
  const options = (name: string, labels: [value: string, label: string][]) => {
    const countOf = counter(name);
    return [...new Map(labels)]
      .map(([value, label]) => ({ value, label, count: countOf(value) }))
      .filter(({ value, count }) => count > 0 || choices[name]!.picked.includes(value));
  };
  const mostFirst = (a: { count: number }, b: { count: number }) => b.count - a.count;
  const range = (name: string) => {
    const values = matching(name).flatMap((row) => ranges[name]!.valueOf(row) ?? []);
    return values.length ? { min: Math.min(...values), max: Math.max(...values) } : undefined;
  };

  const fieldFilters = fieldKeys.flatMap((key): FieldFilter[] => {
    const name = `field:${key}`;
    const same = fields.filter((field) => field.key === key);
    const { kind, label, unit } = same[0]!;
    const filter = { key, label: inLocale(label, locale), kind, unit: unit ?? undefined };
    if (kind === "number") {
      const found = range(name);
      return found ? [{ ...filter, range: found }] : [];
    }
    const found =
      kind === "choice"
        ? options(
            name,
            same.flatMap((field) =>
              (field.choices ?? []).map((c): [string, string] => [
                c.key,
                inLocale(c.label, locale),
              ]),
            ),
          )
        : options(
            name,
            rows.flatMap((row): [string, string][] => {
              const raw = rawValue(row, key);
              return raw == null ? [] : [[textValue(raw, "en"), textValue(raw, locale)]];
            }),
          ).sort(mostFirst);
    return found.length ? [{ ...filter, options: found }] : [];
  });

  const byProduct = new Map<string, Row[]>();
  for (const row of matching()) {
    const key = String(row.product._id);
    byProduct.set(key, [...(byProduct.get(key) ?? []), row]);
  }
  // What a used offer is compared with; the filters may have left the new offers out.
  const newFrom = new Map<string, number>();
  for (const { product, offer } of rows) {
    if (offer?.condition !== "new" || offer.stock <= 0) continue;
    const key = String(product._id);
    newFrom.set(key, Math.min(newFrom.get(key) ?? Infinity, offer.priceCents));
  }
  // Equal products keep the order of their ids, so none shows on two pages.
  const cards = [...byProduct.values()].map(toCard).sort(
    (a, b) =>
      (query.sort === "relevance" && rankOf(a) - rankOf(b)) ||
      // Best sellers of a window follow its ranking: units sold in it, ties as the rank breaks them
      (query.sort === "best_selling" && window && placeOf(a) - placeOf(b)) ||
      ORDER[query.sort](a, b) ||
      bestSelling(a, b),
  );

  return {
    products: cards
      .slice((query.page - 1) * pageSize, query.page * pageSize)
      .map(({ product, best, usedFromCents, sellerCount }) => ({
        slug: product.slug,
        title: inLocale(product.title, locale),
        brand: brandById.get(String(product.brand))?.name ?? "",
        image: product.images[0],
        rating: product.rating,
        ratingCount: product.ratingCount,
        offer: best && {
          id: String(best._id),
          priceCents: best.priceCents,
          compareAtCents: best.compareAtCents ?? undefined,
          condition: best.condition,
          grade: best.grade ?? undefined,
          inStock: best.stock > 0,
          stock: best.stock,
          store: best.store.name,
          claimedPercent:
            sales && percentOff(best) > 0
              ? sales.claimedPercent(String(best._id), best.stock)
              : undefined,
        },
        usedFromCents,
        newFromCents: newFrom.get(String(product._id)),
        sellerCount,
        createdAt: product.createdAt.toISOString(),
        ...(window && {
          sales: {
            units: unitsOf({ product }),
            rank: window.rank.get(String(product._id)),
            change: window.change(String(product._id)),
          },
        }),
      })),
    total: cards.length,
    page: query.page,
    pageSize,
    filters: {
      category: options(
        "category",
        categories.map((c) => [c.slug, inLocale(c.name, locale)]),
      ),
      brand: options(
        "brand",
        brands.map((b) => [b.slug, b.name]),
      ).sort(mostFirst),
      store: options(
        "store",
        rows.flatMap(({ offer }): [string, string][] =>
          offer ? [[offer.store.slug ?? "", offer.store.name]] : [],
        ),
      ).sort(mostFirst),
      condition: counts("condition", CONDITION_FILTERS),
      rating: counts("rating", ["4", "3", "2", "1"]),
      inStock: counter("inStock")("true"),
      discount: counter("discount")("true"),
      minDiscount: counts("minDiscount", DISCOUNT_STEPS.map(String)),
      addedWithin: counts("addedWithin", ADDED_WINDOWS.map(String)),
      soldWithin: sales ? counts("soldWithin", SALES_WINDOWS.map(String)) : undefined,
      price: range("price"),
      fields: fieldFilters,
    },
  };
}
