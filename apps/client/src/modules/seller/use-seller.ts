"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import { useMe } from "@/modules/auth/use-me";
import type { components, paths } from "@/lib/api-types";

/** Panel data waits until the account is known to have the role: a guest or another account is
 * sent away by the layout, and must not fire requests that only answer 401 or 403 (QA N4). */
const useIsSeller = () => !!useMe().data?.roles.includes("seller");

export type SellerStore = components["schemas"]["SellerStore"];
export type SellerOffer = components["schemas"]["SellerOffer"];
export type SellerProduct = components["schemas"]["SellerProduct"];
export type CatalogMatch =
  paths["/api/seller/offers/catalog"]["get"]["responses"]["200"]["content"]["application/json"]["products"][number];
export type TypeField =
  paths["/api/seller/products/fields"]["get"]["responses"]["200"]["content"]["application/json"]["fields"][number];
type PackageTab = NonNullable<
  NonNullable<paths["/api/seller/packages"]["get"]["parameters"]["query"]>["tab"]
>;

// Every seller query starts with "seller", so one invalidation refreshes the panel after a change
const get = async <T>(call: Promise<{ data?: T; response: Response }>, what: string) => {
  const { data, response } = await call;
  if (!data) throw new Error(`GET ${what} answered ${response.status}`);
  return data;
};

/** The store's profile and the side menu's counts. */
export function useSellerStore() {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "store", useLocale()],
    queryFn: () => get(api.GET("/api/seller/store"), "/api/seller/store"),
  });
}

export function useSellerDashboard() {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "dashboard"],
    queryFn: () => get(api.GET("/api/seller/dashboard"), "/api/seller/dashboard"),
  });
}

export function useSellerOffers() {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "offers", useLocale()],
    queryFn: async () => (await get(api.GET("/api/seller/offers"), "/api/seller/offers")).offers,
  });
}

export type { PackageTab };

export function useSellerPackages(tab: PackageTab, page = 1) {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "packages", tab, page],
    queryFn: () =>
      get(
        api.GET("/api/seller/packages", { params: { query: { tab, page } } }),
        "/api/seller/packages",
      ),
    placeholderData: (last) => last,
    // Auto-processing moves packages on every few seconds
    refetchInterval: 10_000,
  });
}

export function useSellerQuestions(tab: "waiting" | "answered") {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "questions", useLocale(), tab],
    queryFn: () =>
      get(
        api.GET("/api/seller/questions", { params: { query: { tab } } }),
        "/api/seller/questions",
      ),
  });
}

export function useSellerProducts() {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "products", useLocale()],
    queryFn: async () =>
      (await get(api.GET("/api/seller/products"), "/api/seller/products")).products,
    // Auto-processing makes a pending product live a few seconds later
    refetchInterval: (query) =>
      query.state.data?.some((p) => p.status === "pending") ? 5000 : false,
  });
}

/** Catalog products for Add an offer, by name, brand or barcode (2 characters or more). */
export function useCatalogSearch(q: string) {
  return useQuery({
    queryKey: ["seller", "catalog", useLocale(), q],
    queryFn: async () =>
      (
        await get(
          api.GET("/api/seller/offers/catalog", { params: { query: { q } } }),
          "/api/seller/offers/catalog",
        )
      ).products,
    enabled: q.length >= 2,
    placeholderData: (last) => last,
  });
}

/** The fields of a category's product type, for Submit a product. */
export function useTypeFields(category: string) {
  return useQuery({
    queryKey: ["seller", "fields", useLocale(), category],
    queryFn: async () =>
      (
        await get(
          api.GET("/api/seller/products/fields", { params: { query: { category } } }),
          "/api/seller/products/fields",
        )
      ).fields,
    enabled: !!category,
  });
}

/** Live products of the brand that look like the title being typed. */
export function useDuplicates(brand: string, title: string) {
  return useQuery({
    queryKey: ["seller", "duplicates", useLocale(), brand, title],
    queryFn: async () =>
      (
        await get(
          api.GET("/api/seller/products/duplicates", { params: { query: { brand, title } } }),
          "/api/seller/products/duplicates",
        )
      ).products,
    enabled: !!brand && title.length >= 3,
    placeholderData: (last) => last,
  });
}

/** A seller change: on success the whole panel refetches; field errors come back as thrown. */
export function useSellerMutation<V>(
  send: (vars: V) => Promise<{ response: Response; error?: unknown }>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: V) => {
      const { response, error } = await send(vars);
      if (!response.ok) throw error ?? new Error(`answered ${response.status}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller"] }),
  });
}

/** The field messages of a 400 answer, keyed by field. */
export const fieldsOf = (error: unknown) =>
  ((error as { error?: { fields?: Record<string, string> } } | null)?.error?.fields ??
    {}) as Record<string, string>;

export function useSellerWallet() {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "wallet"],
    queryFn: () => get(api.GET("/api/seller/wallet"), "/api/seller/wallet"),
  });
}

export type ReviewFilter = "all" | "needs_reply" | "high" | "low";

export function useSellerReviews(filter: ReviewFilter, page: number) {
  return useQuery({
    enabled: useIsSeller(),
    queryKey: ["seller", "reviews", useLocale(), filter, page],
    queryFn: () =>
      get(
        api.GET("/api/seller/reviews", { params: { query: { filter, page } } }),
        "/api/seller/reviews",
      ),
    placeholderData: (last) => last,
  });
}
