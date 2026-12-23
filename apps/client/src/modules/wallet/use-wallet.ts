"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

export type Wallet = components["schemas"]["Wallet"];
export type WalletEntry = Wallet["entries"][number];

/** The buyer's balance, history and totals. Signed-in only. */
export function useWallet() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["wallet", me?.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/wallet");
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    enabled: !!me,
  });
}

/**
 * After a card payment the webhook credits the wallet or places the order a moment later:
 * asks `check` again every second, up to `tries` times, until it answers something.
 */
export async function waitFor<T>(check: () => Promise<T | undefined>, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const found = await check();
    if (found !== undefined) return found;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return undefined;
}
