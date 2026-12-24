"use client";

import { useQuery } from "@tanstack/react-query";
import { api, refresh } from "@/lib/api";

const ask = async () => {
  const { data, response } = await api.GET("/api/auth/session");
  if (!data) throw new Error(`GET /api/auth/session answered ${response.status}`);
  return data;
};

/**
 * The signed-in account, or null for a visitor. The session route answers 200 for visitors, so a
 * guest's page logs no 401s (QA B17). An expired access cookie is refreshed through `refresh`,
 * the one refresh at a time every request shares, then asked again.
 */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const session = await ask();
      if (!session.canRefresh) return session.user;
      return (await refresh()) ? (await ask()).user : null;
    },
  });
}
