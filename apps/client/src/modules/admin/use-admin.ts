"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import { useMe } from "@/modules/auth/use-me";
import type { paths } from "@/lib/api-types";

/** Panel data waits until the account is known to have the role: a guest or another account is
 * sent away by the layout, and must not fire requests that only answer 401 or 403 (QA N4). */
const useIsAdmin = () => !!useMe().data?.roles.includes("superadmin");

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
export type AdminUsers = Json<"/api/admin/users", "get">;
export type AdminUser = AdminUsers["users"][number];
export type UserType = "all" | "buyers" | "sellers" | "admins" | "blocked";
export type AdminRequests = Json<"/api/admin/requests", "get">;
export type AdminRequest = AdminRequests["requests"][number];
export type RequestType = AdminRequest["type"];
export type AdminFinance = Json<"/api/admin/finance", "get">;
export type LedgerType = AdminFinance["ledger"]["entries"][number]["type"];
export type AdminDiscounts = Json<"/api/admin/discounts", "get">;
export type AdminCode = AdminDiscounts["codes"][number];
export type AdminModeration = Json<"/api/admin/moderation", "get">;
export type AdminHome = Json<"/api/admin/home", "get">;

// Every admin query starts with "admin", so one invalidation refreshes the panel after a change
const get = async <T>(call: Promise<{ data?: T; response: Response }>, what: string) => {
  const { data, response } = await call;
  if (!data) throw new Error(`GET ${what} answered ${response.status}`);
  return data;
};

/** Figures, waiting counts and usage; also the side menu's counts. */
export function useAdminDashboard() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "dashboard"],
    queryFn: () => get(api.GET("/api/admin/dashboard"), "/api/admin/dashboard"),
    // Auto-processing moves packages and requests on every few seconds
    refetchInterval: 10_000,
  });
}

export function useAdminSettings() {
  return useQuery({
    enabled: useIsAdmin(),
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
    enabled: useIsAdmin(),
    queryKey: ["admin", "products", useLocale(), query],
    queryFn: () =>
      get(api.GET("/api/admin/products", { params: { query } }), "/api/admin/products"),
    placeholderData: (last) => last,
  });
}

export function useAdminPending() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "pending", useLocale()],
    queryFn: async () =>
      (await get(api.GET("/api/admin/products/pending"), "/api/admin/products/pending")).products,
  });
}

export function useAdminCategories() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "categories"],
    queryFn: async () =>
      (await get(api.GET("/api/admin/categories"), "/api/admin/categories")).categories,
  });
}

export function useAdminBrands() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "brands", useLocale()],
    queryFn: async () => (await get(api.GET("/api/admin/brands"), "/api/admin/brands")).brands,
  });
}

export function useAdminTypes() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "types", useLocale()],
    queryFn: async () => (await get(api.GET("/api/admin/types"), "/api/admin/types")).types,
  });
}

export function useAdminOrders(query: { q?: string; status: OrderState | "all"; page: number }) {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "orders", query],
    queryFn: () => get(api.GET("/api/admin/orders", { params: { query } }), "/api/admin/orders"),
    placeholderData: (last) => last,
    refetchInterval: 10_000,
  });
}

export function useAdminOrder(number: string) {
  return useQuery({
    enabled: useIsAdmin(),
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

export function useAdminUsers(query: { q?: string; type: UserType; page: number }) {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "users", query],
    queryFn: () => get(api.GET("/api/admin/users", { params: { query } }), "/api/admin/users"),
    placeholderData: (last) => last,
  });
}

export function useAdminRequests(query: {
  view: "waiting" | "handled";
  type: RequestType | "all";
  page: number;
}) {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "requests", useLocale(), query],
    queryFn: () =>
      get(api.GET("/api/admin/requests", { params: { query } }), "/api/admin/requests"),
    placeholderData: (last) => last,
    // Auto-processing approves waiting requests every few seconds
    refetchInterval: 10_000,
  });
}

export function useAdminFinance(query: { type: LedgerType | "all"; page: number }) {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "finance", query],
    queryFn: () => get(api.GET("/api/admin/finance", { params: { query } }), "/api/admin/finance"),
    placeholderData: (last) => last,
  });
}

export function useAdminDiscounts() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "discounts", useLocale()],
    queryFn: () => get(api.GET("/api/admin/discounts"), "/api/admin/discounts"),
  });
}

export function useAdminModeration() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "moderation", useLocale()],
    queryFn: () => get(api.GET("/api/admin/moderation"), "/api/admin/moderation"),
  });
}

export function useAdminHome() {
  return useQuery({
    enabled: useIsAdmin(),
    queryKey: ["admin", "home", useLocale()],
    queryFn: () => get(api.GET("/api/admin/home"), "/api/admin/home"),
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
