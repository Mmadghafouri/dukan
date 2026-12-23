"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";
import { useAddresses } from "@/modules/addresses/use-addresses";
import { useCart } from "@/modules/cart/use-cart";

export type Quote = components["schemas"]["CheckoutQuote"];
export type QuoteInput = { code?: string; walletCents?: number };

// The address picked on the Address step, kept for this tab until the order is placed
const KEY = "checkout.address";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn));

export function chooseAddress(id: string | null) {
  if (id) sessionStorage.setItem(KEY, id);
  else sessionStorage.removeItem(KEY);
  listeners.forEach((fn) => fn());
}

/** The address checkout delivers to: the one picked, else the default. */
export function useChosenAddress() {
  const picked = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(KEY),
    () => null,
  );
  const query = useAddresses();
  const list = query.data;
  const address = list?.find((a) => a.id === picked) ?? list?.[0];
  return { address, addresses: list, isPending: query.isPending };
}

export class QuoteError extends Error {
  constructor(
    public code: string,
    public text?: string,
  ) {
    super(code);
  }
}

/**
 * The server's price for the cart now: packages, shipping, discount, wallet and card. Waits for
 * the cart, whose first load after sign-in merges the guest cart, and follows its changes.
 */
export function useQuote(input: QuoteInput = {}) {
  const { data: me } = useMe();
  const cart = useCart();
  return useQuery({
    queryKey: ["quote", me?.id, cart.dataUpdatedAt, input],
    queryFn: async () => {
      const { data, error } = await api.POST("/api/checkout/quote", { body: input });
      if (data) return data;
      const e = (error as { error?: { code?: string; message?: string } })?.error;
      throw new QuoteError(e?.code ?? "failed", e?.message);
    },
    enabled: !!me && cart.isSuccess,
    placeholderData: keepPreviousData,
    retry: (count, err) => !(err instanceof QuoteError && err.code !== "failed") && count < 2,
  });
}
