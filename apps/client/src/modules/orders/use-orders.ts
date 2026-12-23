"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";
import type { PillTone } from "@/ui/status-pill";

export type Order = components["schemas"]["Order"];
export type OrderPackage = Order["packages"][number];
export type OrderStatus = Order["status"];
export type ReturnReason = NonNullable<OrderPackage["returnRequest"]>["reason"];

export const RETURN_REASONS = [
  "changed_mind",
  "damaged",
  "not_as_described",
  "wrong_item",
] as const satisfies ReturnReason[];

/** The Orders page's chips. An open return request counts as Returned (owner, 23 Dec 2026). */
export const ORDER_GROUPS = ["all", "way", "done", "ret", "can"] as const;
export type OrderGroup = (typeof ORDER_GROUPS)[number];

export function orderGroup(status: OrderStatus): Exclude<OrderGroup, "all"> {
  if (status === "delivered") return "done";
  if (status === "cancelled") return "can";
  if (status === "return_requested" || status === "returned") return "ret";
  return "way";
}

// The PRD's status colours; amber only while waiting
export const statusTone: Record<OrderStatus, PillTone> = {
  paid: "grey",
  checking: "amber",
  sending: "navy",
  partly_delivered: "navy",
  delivered: "green",
  cancelled: "red",
  return_requested: "amber",
  returned: "red",
};

/** The steps a package moves through; cancelled and returned are side exits. */
export const STEPS = ["paid", "checking", "sending", "delivered"] as const;

export const canCancel = (p: OrderPackage) => p.status === "paid" || p.status === "checking";

const RETURN_DAYS = 7;
export function canReturn(p: OrderPackage, now = Date.now()) {
  if (p.status !== "delivered" || !p.deliveredAt) return false;
  return now - new Date(p.deliveredAt).getTime() <= RETURN_DAYS * 86_400_000;
}

/** The last day a delivered package can still be returned. */
export const returnUntil = (deliveredAt: string) =>
  new Date(new Date(deliveredAt).getTime() + RETURN_DAYS * 86_400_000);

export function useOrders() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["orders", me?.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/orders");
      if (!data) throw new Error(JSON.stringify(error));
      return data.orders;
    },
    enabled: !!me,
  });
}

/** Whether waiting packages move on their own, and how often (the admin's setting). */
export function useAutoProcessing() {
  return useQuery({
    queryKey: ["settings", "public"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/settings/public");
      if (!data) throw new Error(JSON.stringify(error));
      return { on: data.autoProcessing, seconds: data.autoProcessingSeconds };
    },
  });
}

/** One order; null when it is not this buyer's. */
export function useOrder(number: string) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["orders", me?.id, number],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/orders/{number}", {
        params: { path: { number } },
      });
      if (response.status === 404 || response.status === 400) return null;
      if (!data) throw new Error(`GET /api/orders/${number} answered ${response.status}`);
      return data;
    },
    enabled: !!me,
  });
}

/** Cancels a package; its money is back in the wallet at once. */
export function useCancelPackage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await api.POST("/api/packages/{id}/cancel", {
        params: { path: { id } },
      });
      if (!data) throw error;
      return data;
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        queryClient.invalidateQueries({ queryKey: ["wallet"] }),
      ]),
  });
}

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // the server's limit

/** Uploads one photo for a return request and gives its URL. */
export async function uploadPhoto(file: File) {
  const { data, error } = await api.POST("/api/uploads", {
    // The file itself is the body; the generated type only knows "binary string"
    body: file as unknown as string,
    bodySerializer: (body) => body,
    headers: { "Content-Type": file.type },
  });
  if (!data) throw error;
  return data.url;
}

export function useRequestReturn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...body
    }: {
      id: string;
      reason: ReturnReason;
      details?: string;
      photos: string[];
    }) => {
      const { data, error } = await api.POST("/api/packages/{id}/return", {
        params: { path: { id } },
        body,
      });
      if (!data) throw error;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}
