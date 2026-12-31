"use client";

import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import type { paths } from "@/lib/api-types";

/** The category tree, named in the page's language, with product counts. */
export function useCategories() {
  return useQuery({
    queryKey: ["categories", useLocale()],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/categories");
      if (!data) throw new Error(`GET /api/categories answered ${response.status}`);
      return data.categories;
    },
  });
}

/** Every brand, best-selling first. Brand names are the same in every language. */
export function useBrands() {
  return useQuery({
    queryKey: ["brands"],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/brands");
      if (!data) throw new Error(`GET /api/brands answered ${response.status}`);
      return data.brands;
    },
  });
}

/** The discount codes an admin shows on Deals, ending soonest first. */
export function useFeaturedCodes() {
  return useQuery({
    queryKey: ["featured-codes"],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/discounts/featured");
      if (!data) throw new Error(`GET /api/discounts/featured answered ${response.status}`);
      return data.codes;
    },
  });
}

/** A store's card, trust figures and categories; null when no store has the slug. */
export function useStore(slug: string) {
  return useQuery({
    queryKey: ["store", useLocale(), slug],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/stores/{slug}", {
        params: { path: { slug } },
      });
      if (response.status === 404) return null;
      if (!data) throw new Error(`GET /api/stores answered ${response.status}`);
      return data;
    },
  });
}

/** Everything on a product's page; null when no live product has the slug. */
export const productQuery = (locale: string, slug: string) =>
  queryOptions({
    queryKey: ["product", locale, slug],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/products/{slug}", {
        params: { path: { slug } },
      });
      if (response.status === 404) return null;
      if (!data) throw new Error(`GET /api/products answered ${response.status}`);
      return data;
    },
    // The server counts each call as a view; coming back to the tab is not one
    refetchOnWindowFocus: false,
  });

export function useProduct(slug: string) {
  return useQuery(productQuery(useLocale(), slug));
}

/** The product's best new and used prices over the last six months. */
export function usePriceHistory(slug: string) {
  return useQuery({
    queryKey: ["price-history", slug],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/products/{slug}/price-history", {
        params: { path: { slug } },
      });
      if (!data) throw new Error(`GET /api/products/price-history answered ${response.status}`);
      return data;
    },
  });
}

export type ProductsQuery = NonNullable<paths["/api/products"]["get"]["parameters"]["query"]>;
export type ProductsPage =
  paths["/api/products"]["get"]["responses"]["200"]["content"]["application/json"];

const productsOptions = (query: ProductsQuery, locale: string) =>
  queryOptions({
    queryKey: ["products", locale, query],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/products", { params: { query } });
      if (!data) throw new Error(`GET /api/products answered ${response.status}`);
      return data;
    },
  });

/** One page of products. Give `enabled: false` to wait, for example until its section is near. */
export function useProducts(query: ProductsQuery, { enabled = true } = {}) {
  return useQuery({ ...productsOptions(query, useLocale()), enabled });
}

/**
 * The product list. While a new page loads, the last one stays. With `all`, the pages before it
 * are listed too, for Load more. A product still on its way is undefined.
 */
export function useProductList({ page, ...query }: ProductsQuery & { page: number }, all: boolean) {
  const locale = useLocale();
  const main = useQuery({
    ...productsOptions({ ...query, page }, locale),
    // After an empty list there is nothing worth keeping; skeletons show instead
    placeholderData: (last) => (last?.total ? last : undefined),
  });
  const { data, isPlaceholderData } = main;
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const before = useQueries({
    queries: Array.from({ length: all && data && page <= lastPage ? page - 1 : 0 }, (_, i) =>
      productsOptions({ ...query, page: i + 1 }, locale),
    ),
  });

  const products: (ProductsPage["products"][number] | undefined)[] = data
    ? [
        ...before.flatMap(
          (q) => q.data?.products ?? Array<undefined>(data.pageSize).fill(undefined),
        ),
        // The page that stays is already among the ones before
        ...(isPlaceholderData && before.length
          ? Array<undefined>(Math.min(data.pageSize, data.total - (page - 1) * data.pageSize)).fill(
              undefined,
            )
          : data.products),
      ]
    : [];
  return { ...main, products, lastPage };
}
