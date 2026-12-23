"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";
import { readGuestVisits, withVisit, writeGuestVisits } from "./guest-visits";

export type Visit = { product: components["schemas"]["ProductCard"]; viewedAt: string };

/** The account's visits; on the first load after sign-in, the guest's visits are added once. */
async function accountVisits(): Promise<Visit[]> {
  const guest = readGuestVisits();
  if (guest.length) {
    const { error } = await api.POST("/api/visits", { body: { visits: guest } });
    if (!error) writeGuestVisits([]);
  }
  const { data, error } = await api.GET("/api/visits");
  if (!data) throw new Error(JSON.stringify(error));
  return data.visits;
}

/** A guest's visits from local storage, with each product's card now. */
async function guestVisits(): Promise<Visit[]> {
  const visits = readGuestVisits();
  if (!visits.length) return [];
  const { data, error } = await api.GET("/api/products", {
    params: { query: { slug: visits.map((v) => v.product) } },
  });
  if (!data) throw new Error(JSON.stringify(error));
  const seen = new Map(visits.map((v) => [v.product, v.viewedAt]));
  return data.products.map((product) => ({ product, viewedAt: seen.get(product.slug)! }));
}

/** Products viewed in the last 30 days, newest first, for a guest or the account. */
export function useVisits() {
  const { data: me, isPending } = useMe();
  return useQuery({
    queryKey: ["visits", useLocale(), me?.id ?? null],
    queryFn: me ? accountVisits : guestVisits,
    enabled: !isPending,
  });
}

/** Counts a product page view: the server keeps an account's, local storage a guest's. */
export function useRecordVisit(slug: string) {
  const queryClient = useQueryClient();
  const { data: me, isPending } = useMe();
  const signedIn = !!me;
  useEffect(() => {
    if (isPending) return;
    if (!signedIn) writeGuestVisits(withVisit(readGuestVisits(), slug));
    void queryClient.invalidateQueries({ queryKey: ["visits"] });
  }, [slug, signedIn, isPending, queryClient]);
}

/** Takes one product out of the history, or all of them when no product is given. */
export function useForgetVisits() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  return useMutation({
    mutationFn: async (product?: string) => {
      if (!me) {
        writeGuestVisits(product ? readGuestVisits().filter((v) => v.product !== product) : []);
        return;
      }
      const { error } = product
        ? await api.DELETE("/api/visits/{product}", { params: { path: { product } } })
        : await api.DELETE("/api/visits");
      if (error) throw error;
    },
    onMutate: async (product) => {
      await queryClient.cancelQueries({ queryKey: ["visits"] });
      const before = queryClient.getQueriesData<Visit[]>({ queryKey: ["visits"] });
      queryClient.setQueriesData<Visit[]>({ queryKey: ["visits"] }, (visits) =>
        product ? visits?.filter((v) => v.product.slug !== product) : [],
      );
      return { before };
    },
    onError: (_err, _product, context) =>
      context?.before.forEach(([key, data]) => queryClient.setQueryData(key, data)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["visits"] }),
  });
}
