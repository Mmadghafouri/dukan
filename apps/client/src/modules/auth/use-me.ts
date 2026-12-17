"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** The signed-in account, or null for a visitor. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      // shortcut: no retry through /refresh yet, so an expired access cookie reads as signed out
      // until 3.17 adds it.
      const { data, response } = await api.GET("/api/me");
      if (response.status === 401) return null;
      if (!data) throw new Error(`GET /api/me answered ${response.status}`);
      return data.user;
    },
  });
}
