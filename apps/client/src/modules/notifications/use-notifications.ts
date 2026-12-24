"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  Bell,
  CreditCard,
  MessageSquare,
  Package,
  ShieldCheck,
  Tag,
  TrendingDown,
  UserCheck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useMe } from "@/modules/auth/use-me";

export type Notice = components["schemas"]["Notification"];
export type NoticeCategory = Notice["category"];
export type NoticePrefs = components["schemas"]["NotificationPrefs"];
type Page = { notifications: Notice[]; unreadCount: number; hasMore: boolean };

export const CATEGORIES = [
  "orders",
  "payments",
  "requests",
  "reviews",
  "price_drops",
  "promotions",
  "security",
] as const satisfies NoticeCategory[];

/** All, Unread, or one category. */
export type NoticeFilter = "all" | "unread" | NoticeCategory;

// Each category's icon and tile (A v2 · Notifications); no cream: amber is only for waiting labels
export const categoryLook: Record<NoticeCategory, { Icon: typeof Bell; tile: string }> = {
  orders: { Icon: Package, tile: "bg-navy-tint text-navy-text" },
  payments: { Icon: CreditCard, tile: "bg-success-tint text-success-text" },
  requests: { Icon: UserCheck, tile: "bg-soft text-text-body" },
  reviews: { Icon: MessageSquare, tile: "bg-success-tint text-success-text" },
  price_drops: { Icon: TrendingDown, tile: "bg-brand-tint text-brand-deep" },
  promotions: { Icon: Tag, tile: "bg-brand-tint text-brand-deep" },
  security: { Icon: ShieldCheck, tile: "bg-soft text-text-body" },
};

/** The user's notifications, newest first, in pages of `limit`. */
export function useNotifications(filter: NoticeFilter = "all", limit = 20) {
  const { data: me } = useMe();
  return useInfiniteQuery({
    queryKey: ["notifications", me?.id, filter, limit],
    queryFn: async ({ pageParam }) => {
      const { data, error } = await api.GET("/api/notifications", {
        params: {
          query: {
            limit,
            before: pageParam,
            ...(filter === "unread"
              ? { unread: "true" as const }
              : filter !== "all" && { category: filter }),
          },
        },
      });
      if (!data) throw new Error(JSON.stringify(error));
      return data as Page;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.notifications.at(-1)?.id : undefined),
    enabled: !!me,
  });
}

/** Marks one notice, or all, read; the lists and counts show it at once. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id?: string) => {
      const { response } = id
        ? await api.POST("/api/notifications/{id}/read", { params: { path: { id } } })
        : await api.POST("/api/notifications/read-all");
      if (!response.ok) throw new Error(`Mark read answered ${response.status}`);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      queryClient.setQueriesData<InfiniteData<Page>>({ queryKey: ["notifications"] }, (old) => {
        if (!old) return old;
        const read = old.pages
          .flatMap((p) => p.notifications)
          .filter((n) => !n.read && (!id || n.id === id)).length;
        return {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            unreadCount: id ? Math.max(0, p.unreadCount - read) : 0,
            notifications: p.notifications.map((n) =>
              !id || n.id === id ? { ...n, read: true } : n,
            ),
          })),
        };
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export function usePrefs() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["notifications", me?.id, "prefs"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/notifications/preferences");
      if (!data) throw new Error(JSON.stringify(error));
      return data;
    },
    enabled: !!me,
  });
}

export function useSetPref() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const key = ["notifications", me?.id, "prefs"];
  return useMutation({
    mutationFn: async (body: {
      inApp?: Record<string, boolean>;
      email?: Record<string, boolean>;
    }) => {
      const { data, error } = await api.PATCH("/api/notifications/preferences", { body });
      if (!data) throw error;
      return data;
    },
    // The switch moves at once and goes back if the server says no
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<NoticePrefs>(key);
      if (before) {
        queryClient.setQueryData<NoticePrefs>(key, {
          inApp: { ...before.inApp, ...body.inApp },
          email: { ...before.email, ...body.email },
        });
      }
      return { before };
    },
    onError: (_err, _body, context) => queryClient.setQueryData(key, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** Words a notice in the reader's language: a title, one line under it, and when. */
export function useNoticeText() {
  const t = useTranslations("Notices");
  const locale = useLocale() as Locale;
  return (n: Notice, now = Date.now()) => {
    const d = n.data;
    const values = {
      // A left-to-right isolate keeps "SA-10482" in order inside right-to-left sentences; the
      // word joiner stops a line break at its hyphen.
      order: `\u2066${String(d.order ?? "").replace("-", "-\u2060")}\u2069`,
      n: formatNumber(Number(d.package ?? 0), locale),
      store: String(d.store ?? ""),
      item: String(d.item ?? ""),
      // A rejection's reason, as the admin wrote it, and a category's name
      reason: String(d.reason ?? ""),
      name: String(d.name ?? ""),
      refund: formatPrice(Number(d.refundCents ?? 0), locale),
      amount: formatPrice(Number(d.amountCents ?? 0), locale),
      // A price drop's old and new best price
      from: formatPrice(Number(d.fromCents ?? 0), locale),
      to: formatPrice(Number(d.toCents ?? 0), locale),
    };
    const minutes = Math.floor((now - new Date(n.createdAt).getTime()) / 60_000);
    const when =
      minutes < 1
        ? t("now")
        : minutes < 60
          ? t("minutesAgo", { n: formatNumber(minutes, locale) })
          : minutes < 24 * 60
            ? t("hoursAgo", { n: formatNumber(Math.floor(minutes / 60), locale) })
            : formatDate(n.createdAt, locale, { day: "numeric", month: "short" });
    return {
      title: t(`kinds.${n.kind}.title`, values),
      text: t(`kinds.${n.kind}.text`, values),
      when,
    };
  };
}
