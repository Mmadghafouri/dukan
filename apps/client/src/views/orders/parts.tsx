"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import {
  type Order,
  type OrderPackage,
  type OrderStatus,
  statusTone,
} from "@/modules/orders/use-orders";
import { StatusPill } from "@/ui/status-pill";

export const card =
  "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** An order's or a package's status as a pill (package statuses are a subset). */
export function OrderPill({ status, className }: { status: OrderStatus; className?: string }) {
  const t = useTranslations("Orders");
  return (
    <StatusPill tone={statusTone[status]} className={className}>
      {t(`status.${status}`)}
    </StatusPill>
  );
}

/** Up to `max` item pictures, overlapping. */
export function Thumbs({
  order,
  max = 3,
  className,
}: {
  order: Order;
  max?: number;
  className?: string;
}) {
  const items = order.packages.flatMap((p) => p.items).slice(0, max);
  return (
    <span className="flex flex-none">
      {items.map((item, i) => (
        <LineImage
          key={i}
          line={item}
          className={cn(
            "size-10 rounded-[10px] shadow-[0_0_0_2px_var(--color-surface)]",
            i > 0 && "-ms-2.5",
            className,
          )}
        />
      ))}
    </span>
  );
}

/** When a cancelled or returned package's money went back to the wallet. */
export const refundedAt = (p: OrderPackage) =>
  p.history.findLast((h) => h.status === "cancelled" || h.status === "returned")?.at;

/** The first item's title, and a second line: the other items, the seller, or the refund. */
export function useItemsSummary() {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  return (order: Order) => {
    const items = order.packages.flatMap((p) => p.items);
    const first = items[0]?.title ?? "";
    const refund = order.packages.map(refundedAt).find(Boolean);
    const more =
      (order.status === "cancelled" || order.status === "returned") && refund
        ? t("refundedOn", { date: formatDate(refund, locale, { day: "numeric", month: "short" }) })
        : items.length > 1
          ? `+ ${items
              .slice(1)
              .map((i) => i.title)
              .join(", ")}`
          : (order.packages[0]?.store.name ?? "");
    return { first, more, count: items.length };
  };
}
