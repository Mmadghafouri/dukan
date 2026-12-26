"use client";

import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useRouter } from "@/i18n/navigation";
import { getPusher, userChannel } from "@/lib/pusher";
import { useMe } from "@/modules/auth/use-me";
import { notify } from "@/ui/toaster";
import { type Notice, type NoticeCategory, useNoticeText } from "./use-notifications";

// Which cached data each category's events change
const refreshes: Partial<Record<NoticeCategory, string[][]>> = {
  orders: [["orders"], ["wallet"]],
  payments: [["wallet"]],
  requests: [["me"], ["requests"]],
};

const good = new Set<Notice["kind"]>([
  "package_delivered",
  "return_refunded",
  "deposit_added",
  "seller_approved",
  "admin_approved",
  "category_added",
  "earning_released",
  "withdrawal_paid",
  "product_live",
  "price_drop",
]);

function refresh(queryClient: QueryClient, category: NoticeCategory) {
  for (const queryKey of [["notifications"], ...(refreshes[category] ?? [])]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

/**
 * Joins the signed-in user's private channel. Each event refreshes the data it changes; a new
 * notification also shows a toast. Renders nothing.
 */
export function LiveUpdates() {
  const id = useMe().data?.id;
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations("Notices");
  const word = useNoticeText();
  // The latest helpers, so a language switch does not rejoin the channel
  const latest = useRef({ word, t, router });
  useEffect(() => {
    latest.current = { word, t, router };
  });

  useEffect(() => {
    const pusher = getPusher();
    if (!pusher || !id) return;
    const name = userChannel(id);
    const channel = pusher.subscribe(name);
    channel.bind("notification", (n: Notice) => {
      refresh(queryClient, n.category);
      const { word, t, router } = latest.current;
      const { title, text } = word(n);
      (good.has(n.kind) ? notify.success : notify.info)(title, {
        description: text,
        action: { label: t("open"), onClick: () => router.push(n.link) },
      });
    });
    channel.bind("changed", ({ category }: { category: NoticeCategory }) =>
      refresh(queryClient, category),
    );
    // A sign-in started or ended on this account: Profile's Active sessions reloads
    channel.bind("sessions", () => void queryClient.invalidateQueries({ queryKey: ["sessions"] }));
    return () => {
      channel.unbind_all();
      pusher.unsubscribe(name);
    };
  }, [id, queryClient]);

  return null;
}
