"use client";

import {
  createSerializer,
  parseAsInteger,
  parseAsNativeArrayOf,
  parseAsNumberLiteral,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
} from "nuqs";
import {
  ADDED_WINDOWS,
  DISCOUNT_STEPS,
  GRADES,
  PRESETS,
  type PresetPage,
  SOLD_WINDOWS,
  SORTS,
  type Preset,
} from "./presets";

export { GRADES, SORTS };

// The same names as the query of GET /api/products
const parsers = {
  q: parseAsString,
  category: parseAsString,
  brand: parseAsNativeArrayOf(parseAsString),
  store: parseAsNativeArrayOf(parseAsString),
  condition: parseAsNativeArrayOf(parseAsStringLiteral(["new", "used", ...GRADES])),
  field: parseAsNativeArrayOf(parseAsString),
  minPriceCents: parseAsInteger,
  maxPriceCents: parseAsInteger,
  rating: parseAsNumberLiteral([1, 2, 3, 4]),
  inStock: parseAsStringLiteral(["true"]),
  discount: parseAsStringLiteral(["true"]),
  minDiscount: parseAsNumberLiteral(DISCOUNT_STEPS),
  soldWithin: parseAsNumberLiteral(SOLD_WINDOWS),
  addedWithin: parseAsNumberLiteral(ADDED_WINDOWS),
  // No default here: a preset has its own
  sort: parseAsStringLiteral(SORTS),
  page: parseAsInteger.withDefault(1),
};
const serialize = createSerializer(parsers);

export type ListState = Omit<inferParserType<typeof parsers>, "sort"> & {
  sort: (typeof SORTS)[number];
};
export type ListFilters = ReturnType<typeof useListFilters>;

const NONE = {
  category: null,
  brand: null,
  store: null,
  condition: null,
  field: null,
  minPriceCents: null,
  maxPriceCents: null,
  rating: null,
  inStock: null,
  discount: null,
  minDiscount: null,
  soldWithin: null,
  addedWithin: null,
  page: null,
};

/** The value added to the list, or taken out when it is there. */
export const toggled = <T>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/**
 * The filters, sorting and page of a product list, kept in the URL: each change is a step the Back
 * button undoes. A category, brand or store page fixes its own filter; a preset page (Deals, Best
 * sellers, Used, New arrivals) keeps its filter on and starts from its own sort and window.
 */
export function useListFilters(fixed: {
  category?: string;
  brand?: string;
  store?: string;
  preset?: Preset;
}) {
  const [raw, setState] = useQueryStates(parsers, { history: "push" });
  const preset: Partial<PresetPage> = fixed.preset ? PRESETS[fixed.preset] : {};
  const defaultSort = preset.sort ?? "relevance";
  const state: ListState = { ...raw, sort: raw.sort ?? defaultSort };
  const on = (name: Preset) => fixed.preset === name;
  const condition = on("used") ? state.condition.filter((c) => c !== "new") : state.condition;
  /** The page's own window or step goes back out of the URL at its default. */
  const clean = (change: Partial<{ [K in keyof ListState]: ListState[K] | null }>) => ({
    ...change,
    ...(change.sort === defaultSort && { sort: null }),
    ...(change.soldWithin === preset.soldWithin && { soldWithin: null }),
    ...(change.addedWithin === preset.addedWithin && { addedWithin: null }),
  });
  /** The URL's own values, for links to other lists. */
  const rest = { ...raw, page: null };
  const pagePath = fixed.preset ? PRESETS[fixed.preset].path : "/search";

  return {
    state,
    fixed,
    /** For the API. What it would refuse in a hand-written URL is left out. */
    query: {
      q: state.q?.slice(0, 100) || undefined,
      category: fixed.category ?? (state.category || undefined),
      brand: fixed.brand ? [fixed.brand] : state.brand,
      store: fixed.store ? [fixed.store] : state.store,
      condition: on("used") && !condition.length ? ["used" as const] : condition,
      field: state.field.filter((entry) => /^[^:]+:.+$/.test(entry)),
      minPriceCents: state.minPriceCents === null ? undefined : Math.max(0, state.minPriceCents),
      maxPriceCents: state.maxPriceCents === null ? undefined : Math.max(0, state.maxPriceCents),
      rating: state.rating ?? undefined,
      inStock: state.inStock ?? undefined,
      discount: on("deals") ? ("true" as const) : (state.discount ?? undefined),
      // Each window works on its own page only, which has the box that shows it
      minDiscount: on("deals") ? (state.minDiscount ?? undefined) : undefined,
      soldWithin: on("best") ? (state.soldWithin ?? preset.soldWithin) : undefined,
      addedWithin: on("new") ? (state.addedWithin ?? preset.addedWithin) : undefined,
      sort: state.sort,
      page: Math.max(1, state.page),
    },
    /** Changes filters or sorting, from the first page on. */
    set: (change: Partial<{ [K in keyof ListState]: ListState[K] | null }>) =>
      void setState({ ...clean(change), page: null }),
    /** Keeps the search words and the sorting. */
    clear: () => void setState(NONE),
    setPage: (page: number, options?: Parameters<typeof setState>[1]) =>
      void setState({ page }, options),
    /** The same list in another category, or in all of them. */
    categoryHref(slug?: string) {
      if (fixed.category) {
        return (slug ? `/c/${slug}` : "/search") + serialize({ ...rest, category: null });
      }
      const page = fixed.brand ? `/b/${fixed.brand}` : fixed.store ? `/s/${fixed.store}` : pagePath;
      return page + serialize({ ...rest, category: slug ?? null });
    },
    /** All products with the other filters kept: the preset and its own box taken off. */
    exitHref: (change: Partial<{ [K in keyof ListState]: ListState[K] | null }> = {}) =>
      "/search" +
      serialize({
        ...rest,
        minDiscount: null,
        soldWithin: null,
        addedWithin: null,
        ...(on("deals") && { discount: null }),
        ...(on("used") && { condition: null }),
        ...change,
      }),
  };
}
