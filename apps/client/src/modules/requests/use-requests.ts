"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

export type SellerRequest = components["schemas"]["SellerRequest"];
export type AdminRequest = components["schemas"]["AdminRequest"];
export type RequestStatus = SellerRequest["status"];

export const SELL_CONDITIONS = ["new", "used", "both"] as const;
export const STARTING_SIZES = ["1-20", "21-100", "100+"] as const;
export const COUNTRIES = ["IQ", "IR", "TR"] as const;
export const ID_TYPES = ["national_id", "passport"] as const;
export const BANKS = ["rafidain", "rasheed", "tbi", "kib"] as const;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** An API error body as the server sends it: a code, a message and per-field messages. */
export type ApiError = {
  error?: { code?: string; message?: string; fields?: Record<string, string> };
};

/** The account's latest Become a seller request, or null. Refreshed live by LiveUpdates. */
export function useSellerRequest() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["requests", "seller", me?.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/requests/seller");
      if (!data) throw new Error(JSON.stringify(error));
      return data.request;
    },
    enabled: !!me,
  });
}

/** The account's latest Become an admin request, or null. Refreshed live by LiveUpdates. */
export function useAdminRequest() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["requests", "admin", me?.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/requests/admin");
      if (!data) throw new Error(JSON.stringify(error));
      return data.request;
    },
    enabled: !!me,
  });
}

export function useSendAdminRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reason: string) => {
      const { data, error } = await api.POST("/api/requests/admin", { body: { reason } });
      if (!data) throw error as ApiError;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["requests"] }),
  });
}

/** Sends the five parts as multipart form data; `categories` once per slug. */
export function useSendSellerRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (form: FormData) => {
      const { data, error } = await api.POST("/api/requests/seller", {
        // The browser sets the multipart boundary itself
        body: form as never,
        bodySerializer: (body) => body as unknown as FormData,
      });
      if (!data) throw error as ApiError;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["requests"] }),
  });
}
