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

export const SORTS = [
  "relevance",
  "best_selling",
  "most_viewed",
  "newest",
  "price_asc",
  "price_desc",
  "top_rated",
] as const;
export const GRADES = ["like_new", "good", "fair"] as const;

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
  sort: parseAsStringLiteral(SORTS).withDefault("relevance"),
  page: parseAsInteger.withDefault(1),
};
const serialize = createSerializer(parsers);

export type ListState = inferParserType<typeof parsers>;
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
  page: null,
};

/** The value added to the list, or taken out when it is there. */
export const toggled = <T>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/**
 * The filters, sorting and page of a product list, kept in the URL: each change is a step the Back
 * button undoes. A category, brand or store page fixes its own filter.
 */
export function useListFilters(fixed: { category?: string; brand?: string; store?: string }) {
  const [state, setState] = useQueryStates(parsers, { history: "push" });

  return {
    state,
    fixed,
    /** For the API. What it would refuse in a hand-written URL is left out. */
    query: {
      q: state.q?.slice(0, 100) || undefined,
      category: fixed.category ?? (state.category || undefined),
      brand: fixed.brand ? [fixed.brand] : state.brand,
      store: fixed.store ? [fixed.store] : state.store,
      condition: state.condition,
      field: state.field.filter((entry) => /^[^:]+:.+$/.test(entry)),
      minPriceCents: state.minPriceCents === null ? undefined : Math.max(0, state.minPriceCents),
      maxPriceCents: state.maxPriceCents === null ? undefined : Math.max(0, state.maxPriceCents),
      rating: state.rating ?? undefined,
      inStock: state.inStock ?? undefined,
      discount: state.discount ?? undefined,
      sort: state.sort,
      page: Math.max(1, state.page),
    },
    /** Changes filters or sorting, from the first page on. */
    set: (change: Partial<{ [K in keyof ListState]: ListState[K] | null }>) =>
      void setState({ ...change, page: null }),
    /** Keeps the search words and the sorting. */
    clear: () => void setState(NONE),
    setPage: (page: number, options?: Parameters<typeof setState>[1]) =>
      void setState({ page }, options),
    /** The same list in another category, or in all of them. */
    categoryHref(slug?: string) {
      const rest = { ...state, page: null, category: null };
      if (fixed.category) return (slug ? `/c/${slug}` : "/search") + serialize(rest);
      const page = fixed.brand
        ? `/b/${fixed.brand}`
        : fixed.store
          ? `/s/${fixed.store}`
          : "/search";
      return page + serialize({ ...rest, category: slug ?? null });
    },
  };
}
