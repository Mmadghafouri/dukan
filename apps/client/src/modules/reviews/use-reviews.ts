"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import type { components, paths } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

export type Review = components["schemas"]["Review"];
export type ReviewSummary = components["schemas"]["ReviewSummary"];
type ReviewQuery = NonNullable<paths["/api/reviews"]["get"]["parameters"]["query"]>;
export type ReviewSort = NonNullable<ReviewQuery["sort"]>;
export type ToReviewLine =
  paths["/api/reviews/to-review"]["get"]["responses"]["200"]["content"]["application/json"]["lines"][number];

export const REVIEW_SORTS = [
  "newest",
  "helpful",
  "highest",
  "lowest",
] as const satisfies ReviewSort[];
/** The filter chips (M-Product): all, five stars, used items, with photos. */
export const REVIEW_FILTERS = ["all", "five", "used", "photos"] as const;
export type ReviewFilter = (typeof REVIEW_FILTERS)[number];

const filterQuery: Record<ReviewFilter, Partial<ReviewQuery>> = {
  all: {},
  five: { stars: 5 },
  used: { condition: "used" },
  photos: { photos: "true" },
};

/** A product's review summary and its reviews, a page at a time. */
export function useProductReviews(product: string, sort: ReviewSort, filter: ReviewFilter) {
  const { data: me } = useMe();
  return useInfiniteQuery({
    // The account: myVote differs per reader
    queryKey: ["reviews", useLocale(), product, sort, filter, me?.id],
    queryFn: async ({ pageParam }) => {
      const { data, error } = await api.GET("/api/reviews", {
        params: { query: { product, sort, page: pageParam, ...filterQuery[filter] } },
      });
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
}

/** The buyer's delivered order lines without a review, optionally of one product. */
export function useToReview(product?: string) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["to-review", me?.id, product],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/reviews/to-review", {
        params: { query: { product } },
      });
      if (!data) throw new Error(JSON.stringify(error));
      return data.lines;
    },
    enabled: !!me,
  });
}

export type ReviewInput = NonNullable<
  paths["/api/reviews"]["post"]["requestBody"]
>["content"]["application/json"];

export function useWriteReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: ReviewInput) => {
      const { data, error } = await api.POST("/api/reviews", { body });
      if (!data) throw error;
      return data;
    },
    onSettled: () =>
      Promise.all(
        ["reviews", "to-review", "product", "store-reviews"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

export function useReportReview() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.POST("/api/reviews/{id}/report", {
        params: { path: { id } },
        body: {},
      });
      if (error) throw error;
    },
  });
}

/** The signed-in buyer's own reviews, newest first. */
export function useMyReviews() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["reviews", "mine", me?.id, useLocale()],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/reviews/mine");
      if (!data) throw new Error(JSON.stringify(error));
      return data.reviews;
    },
    enabled: !!me,
  });
}

export type ReviewEdit = NonNullable<
  paths["/api/reviews/{id}"]["put"]["requestBody"]
>["content"]["application/json"];

const refreshReviews = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all(
    ["reviews", "to-review", "product", "store-reviews"].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  );

/** Changes one of the buyer's reviews, or deletes it when no body is given. */
export function useChangeReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body?: ReviewEdit }) => {
      const params = { path: { id } };
      const { error } = body
        ? await api.PUT("/api/reviews/{id}", { params, body })
        : await api.DELETE("/api/reviews/{id}", { params });
      if (error) throw error;
    },
    onSettled: () => refreshReviews(queryClient),
  });
}

/** A store's rating summary and the reviews of what it sold, a page at a time. */
export function useStoreReviews(slug: string) {
  const { data: me } = useMe();
  return useInfiniteQuery({
    queryKey: ["store-reviews", useLocale(), slug, me?.id],
    queryFn: async ({ pageParam }) => {
      const { data, error } = await api.GET("/api/stores/{slug}/reviews", {
        params: { path: { slug }, query: { page: pageParam } },
      });
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
}
