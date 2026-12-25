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
