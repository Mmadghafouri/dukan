"use client";

import { useQuery } from "@tanstack/react-query";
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

/** One page of products. Give `enabled: false` to wait, for example until its section is near. */
export function useProducts(
  query: NonNullable<paths["/api/products"]["get"]["parameters"]["query"]>,
  { enabled = true } = {},
) {
  return useQuery({
    queryKey: ["products", useLocale(), query],
    enabled,
    queryFn: async () => {
      const { data, response } = await api.GET("/api/products", { params: { query } });
      if (!data) throw new Error(`GET /api/products answered ${response.status}`);
      return data;
    },
  });
}
