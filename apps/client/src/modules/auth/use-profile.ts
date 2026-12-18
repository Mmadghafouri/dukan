"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { paths } from "@/lib/api-types";
import { useMe } from "./use-me";

export type Profile = paths["/api/me"]["get"]["responses"]["200"]["content"]["application/json"];

/** The account with its sign-in methods. `save` stores what a /api/me route answered. */
export function useProfile() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const query = useQuery({
    queryKey: ["profile", me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, response } = await api.GET("/api/me");
      if (!data) throw new Error(`GET /api/me answered ${response.status}`);
      return data;
    },
  });

  function save(profile: Profile) {
    queryClient.setQueryData(["profile", profile.user.id], profile);
    queryClient.setQueryData(["me"], profile.user);
  }

  return { profile: query.data, failed: query.isError, save };
}
