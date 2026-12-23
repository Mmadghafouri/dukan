"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

export type ListSummary = components["schemas"]["ListSummary"];

/** The signed-in user's lists, Favorites first; empty for a visitor. */
export function useLists() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["lists", me?.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/lists");
      if (!data) throw new Error(JSON.stringify(error));
      return data.lists;
    },
    enabled: !!me,
  });
}

/** The list with this product added or taken out, as the server will have it. */
export function toggled(list: ListSummary, product: string, on: boolean): ListSummary {
  const products = list.products.filter((slug) => slug !== product);
  if (on) products.unshift(product);
  return { ...list, products, count: products.length };
}

/** Adds a product to a list or takes it out; the hearts and checkboxes change at once. */
export function useToggleItem() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const key = ["lists", me?.id];
  return useMutation({
    mutationFn: async ({ list, product, on }: { list: string; product: string; on: boolean }) => {
      const params = { path: { id: list } };
      const { error } = on
        ? await api.POST("/api/lists/{id}/items", { params, body: { product } })
        : await api.DELETE("/api/lists/{id}/items/{product}", {
            params: { path: { id: list, product } },
          });
      if (error) throw error;
    },
    onMutate: async ({ list, product, on }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<ListSummary[]>(key);
      queryClient.setQueryData<ListSummary[]>(key, (lists) =>
        lists?.map((l) => (l.id === list ? toggled(l, product, on) : l)),
      );
      return { before };
    },
    onError: (_err, _vars, context) => queryClient.setQueryData(key, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["lists"] }),
  });
}

/** Makes a named list, with the product in it when one is given; resolves to the new list's id. */
export function useCreateList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, product }: { name: string; product?: string }) => {
      const { data, error } = await api.POST("/api/lists", { body: { name } });
      if (!data) throw error;
      // The answer is every list, oldest first: the new one is last
      const made = data.lists.at(-1)?.id ?? "";
      if (product) {
        const { error: addError } = await api.POST("/api/lists/{id}/items", {
          params: { path: { id: made } },
          body: { product },
        });
        if (addError) throw addError;
      }
      return made;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["lists"] }),
  });
}

export type ListDetail = components["schemas"]["List"];

/** One list with each product's card and what changed since it was added. */
export function useList(id: string | undefined) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["lists", me?.id, id, useLocale()],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/lists/{id}", { params: { path: { id: id! } } });
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    enabled: !!me && !!id,
  });
}

/** Renames a list, or deletes it when no name is given. */
export function useChangeList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name?: string }) => {
      const params = { path: { id } };
      const { error } = name
        ? await api.PATCH("/api/lists/{id}", { params, body: { name } })
        : await api.DELETE("/api/lists/{id}", { params });
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["lists"] }),
  });
}

/** The list's private share token, made on first use. */
export function useShareList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await api.POST("/api/lists/{id}/share", {
        params: { path: { id } },
      });
      if (!data) throw error;
      return data.shareToken;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["lists"] }),
  });
}

/** A list opened from its share link; null when the link is wrong. */
export function useSharedList(token: string) {
  return useQuery({
    queryKey: ["shared-list", token, useLocale()],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/lists/shared/{token}", {
        params: { path: { token } },
      });
      if (response.status === 404 || response.status === 400) return null;
      if (!data) throw new Error(`GET /api/lists/shared answered ${response.status}`);
      return data;
    },
  });
}
