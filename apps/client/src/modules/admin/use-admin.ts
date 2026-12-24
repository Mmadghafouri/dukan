"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import type { paths } from "@/lib/api-types";

type Json<P extends keyof paths, M extends "get"> = paths[P][M] extends {
  responses: { 200: { content: { "application/json": infer T } } };
}
  ? T
  : never;

export type AdminDashboard = Json<"/api/admin/dashboard", "get">;
export type AdminSettings = Json<"/api/admin/settings", "get">;
export type AdminProducts = Json<"/api/admin/products", "get">;
export type AdminProduct = AdminProducts["products"][number];
export type ProductStatus = AdminProduct["status"];
export type PendingProduct = Json<"/api/admin/products/pending", "get">["products"][number];
export type AdminCategory = Json<"/api/admin/categories", "get">["categories"][number];
export type AdminBrand = Json<"/api/admin/brands", "get">["brands"][number];
export type AdminType = Json<"/api/admin/types", "get">["types"][number];
export type AdminOrders = Json<"/api/admin/orders", "get">;
export type OrderState = AdminOrders["orders"][number]["status"];
export type AdminOrder = Json<"/api/admin/orders/{number}", "get">;
export type AdminPackage = AdminOrder["packages"][number];

// Every admin query starts with "admin", so one invalidation refreshes the panel after a change
const get = async <T>(call: Promise<{ data?: T; response: Response }>, what: string) => {
  const { data, response } = await call;
  if (!data) throw new Error(`GET ${what} answered ${response.status}`);
  return data;
};

/** Figures, waiting counts and usage; also the side menu's counts. */
export function useAdminDashboard() {
  return useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: () => get(api.GET("/api/admin/dashboard"), "/api/admin/dashboard"),
    // Auto-processing moves packages and requests on every few seconds
    refetchInterval: 10_000,
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => get(api.GET("/api/admin/settings"), "/api/admin/settings"),
  });
}

export function useAdminProducts(query: {
  q?: string;
  status: ProductStatus | "all";
  page: number;
}) {
  return useQuery({
    queryKey: ["admin", "products", useLocale(), query],
    queryFn: () =>
      get(api.GET("/api/admin/products", { params: { query } }), "/api/admin/products"),
    placeholderData: (last) => last,
  });
}

export function useAdminPending() {
  return useQuery({
    queryKey: ["admin", "pending", useLocale()],
    queryFn: async () =>
      (await get(api.GET("/api/admin/products/pending"), "/api/admin/products/pending")).products,
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () =>
      (await get(api.GET("/api/admin/categories"), "/api/admin/categories")).categories,
  });
}

export function useAdminBrands() {
  return useQuery({
    queryKey: ["admin", "brands", useLocale()],
    queryFn: async () => (await get(api.GET("/api/admin/brands"), "/api/admin/brands")).brands,
  });
}

export function useAdminTypes() {
  return useQuery({
    queryKey: ["admin", "types", useLocale()],
    queryFn: async () => (await get(api.GET("/api/admin/types"), "/api/admin/types")).types,
  });
}

export function useAdminOrders(query: { q?: string; status: OrderState | "all"; page: number }) {
  return useQuery({
    queryKey: ["admin", "orders", query],
    queryFn: () => get(api.GET("/api/admin/orders", { params: { query } }), "/api/admin/orders"),
    placeholderData: (last) => last,
    refetchInterval: 10_000,
  });
}

export function useAdminOrder(number: string) {
  return useQuery({
    queryKey: ["admin", "order", number],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/admin/orders/{number}", {
        params: { path: { number } },
      });
      if (response.status === 404) return null;
      if (!data) throw new Error(`GET /api/admin/orders/${number} answered ${response.status}`);
      return data;
    },
    refetchInterval: 10_000,
  });
}

/** An admin change: on success the whole panel refetches; a refused answer is thrown. */
export function useAdminMutation<V, R = unknown>(
  send: (vars: V) => Promise<{ response: Response; error?: unknown; data?: R }>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: V) => {
      const { response, error, data } = await send(vars);
      if (!response.ok) throw error ?? new Error(`answered ${response.status}`);
      return data as R;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}

/** The field messages of a 400 answer, keyed by field. */
export const fieldsOf = (error: unknown) =>
  ((error as { error?: { fields?: Record<string, string> } } | null)?.error?.fields ??
    {}) as Record<string, string>;

/** Requests waiting for an admin, of every kind, from the dashboard. */
export const waitingRequests = (w: AdminDashboard["waiting"]) =>
  w.sellerRequests.n + w.adminRequests.n + w.categoryRequests.n + w.returns.n + w.withdrawals.n;
