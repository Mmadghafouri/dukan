"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { paths } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

type History =
  paths["/api/search/history"]["get"]["responses"]["200"]["content"]["application/json"];

/** The value once it has not changed for `ms`; empty until then. */
function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * What matches the words typed so far, grouped. The last answer stays while the next one loads;
 * `stale` says the shown answer is for other words, so it must not be read as this search's.
 */
export function useSuggestions(words: string) {
  const q = useDebounced(words, 250);
  const query = useQuery({
    queryKey: ["search", useLocale(), q],
    enabled: q !== "",
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const { data, response } = await api.GET("/api/search/suggest", {
        params: { query: { q } },
        signal,
      });
      if (!data) throw new Error(`GET /api/search/suggest answered ${response.status}`);
      return data;
    },
  });
  return { ...query, stale: query.isPlaceholderData || q !== words };
}

/** The closest product titles when the words have a typo; none when they match as typed. */
export function useDidYouMean(q: string) {
  return useQuery({
    queryKey: ["did-you-mean", useLocale(), q],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/search/did-you-mean", {
        params: { query: { q } },
      });
      if (!data) throw new Error(`GET /api/search/did-you-mean answered ${response.status}`);
      return data.suggestions;
    },
  });
}

const HISTORY = "search-history";

/** The signed-in user's last searches and the popular ones. */
export function useSearchHistory() {
  const { data: me, isPending } = useMe();
  return useQuery({
    // Per user, so the next person on this browser never sees another's searches
    queryKey: [HISTORY, useLocale(), me?.id],
    enabled: !isPending,
    queryFn: async () => {
      const { data, response } = await api.GET("/api/search/history");
      if (!data) throw new Error(`GET /api/search/history answered ${response.status}`);
      return data;
    },
  });
}

/** Keeps a search the visitor ran. Nothing waits for it, and losing one does no harm. */
export function useRememberSearch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (q: string) => api.POST("/api/search/history", { body: { q } }),
    onSettled: () => client.invalidateQueries({ queryKey: [HISTORY] }),
  }).mutate;
}

/** Forgets one recent search, or all of them without a word. The row leaves at once. */
export function useForgetSearch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (q?: string) => api.DELETE("/api/search/history", { params: { query: { q } } }),
    onMutate: async (q) => {
      await client.cancelQueries({ queryKey: [HISTORY] });
      client.setQueriesData<History>(
        { queryKey: [HISTORY] },
        (old) => old && { ...old, recent: q ? old.recent.filter((r) => r !== q) : [] },
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: [HISTORY] }),
  }).mutate;
}
