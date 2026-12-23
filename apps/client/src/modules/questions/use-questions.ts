"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

export type Question = components["schemas"]["Question"];
export type Answer = components["schemas"]["Answer"];
export type Reply = components["schemas"]["Reply"];

/** A product's questions, newest first, a page at a time. */
export function useQuestions(product: string) {
  const { data: me } = useMe();
  return useInfiniteQuery({
    queryKey: ["questions", product, me?.id],
    queryFn: async ({ pageParam }) => {
      const { data, error } = await api.GET("/api/questions", {
        params: { query: { product, page: pageParam } },
      });
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
}

export function useAsk(product: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (text: string) => {
      const { data, error } = await api.POST("/api/questions", { body: { product, text } });
      if (!data) throw error;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["questions", product] }),
  });
}

/** Answers a question, or replies to an answer when `parent` is given. */
export function useAnswer(product: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, text, parent }: { id: string; text: string; parent?: string }) => {
      const { data, error } = await api.POST("/api/questions/{id}/answers", {
        params: { path: { id } },
        body: { text, parent },
      });
      if (!data) throw error;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["questions", product] }),
  });
}

export type MyQuestion = components["schemas"]["MyQuestion"];

/** Questions the buyer asked, or answered, with the one answer to show for each. */
export function useMyQuestions(tab: "asked" | "answered") {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["questions", "mine", tab, me?.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/questions/mine", { params: { query: { tab } } });
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    enabled: !!me,
  });
}
