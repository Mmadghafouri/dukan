"use client";

import { ChevronRight, Package, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { ORDER_GROUPS, type OrderGroup, orderGroup, useOrders } from "@/modules/orders/use-orders";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { card, OrderPill, Thumbs, useItemsSummary } from "./parts";

/** The buyer's orders with a status filter and a search (A v2 · Orders, M-Orders). */
export function OrdersView() {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { data: orders, isPending } = useOrders();
  const summary = useItemsSummary();
  const [group, setGroup] = useState<OrderGroup>("all");
  const [query, setQuery] = useState("");

  if (isPending || !orders) {
    return (
      <>
        <Skeleton className="h-16 w-60" />
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      </>
    );
  }

  const q = query.trim().toLowerCase();
  const rows = orders
    .map((o) => ({ order: o, ...summary(o) }))
    .filter(
      ({ order, first, more }) =>
        (group === "all" || orderGroup(order.status) === group) &&
        (!q || `${order.number} ${first} ${more}`.toLowerCase().includes(q)),
    );
  const countOf = (g: OrderGroup) =>
    g === "all" ? orders.length : orders.filter((o) => orderGroup(o.status) === g).length;
  const clear = () => {
    setGroup("all");
    setQuery("");
  };

  if (orders.length === 0) {
    return (
      <>
        <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px]">{t("title")}</h1>
        <EmptyState
          icon={<Package strokeWidth={1.8} />}
          title={t("noneYet")}
          text={t("noneYetText")}
          action={
            <Link href="/" className={buttonVariants()}>
              {t("startShopping")}
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:gap-1">
        <div className="max-md:flex max-md:w-full max-md:items-baseline max-md:justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px]">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:mt-0 max-md:text-[12.5px]">
            {rows.length === orders.length
              ? t("count", { count: orders.length, n: n(orders.length) })
              : t("countOf", { n: n(rows.length), total: n(orders.length) })}
          </p>
        </div>
        <label className="flex h-10.5 flex-[0_1_340px] items-center gap-2 rounded-md border border-line-control bg-surface px-3 text-text-label focus-within:border-ink max-md:hidden">
          <Search className="size-4 flex-none" strokeWidth={2} aria-hidden />
          <input
            type="search"
            aria-label={t("search")}
            placeholder={t("searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-text-label"
          />
        </label>
      </div>

      <div
        role="group"
        aria-label={t("filter")}
        className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
      >
        {ORDER_GROUPS.map((g) => (
          <Chip key={g} pressed={group === g} count={n(countOf(g))} onClick={() => setGroup(g)}>
            {t(`groups.${g}`)}
          </Chip>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Package strokeWidth={1.8} />}
          title={t("noMatch")}
          text={t("noMatchText")}
          action={
            <Button variant="white" onClick={clear}>
              {t("clear")}
            </Button>
          }
        />
      ) : (
        <>
          <div className={cn(card, "relative overflow-x-auto max-md:hidden")}>
            <table className="w-full min-w-205 text-[13.5px]">
              <thead>
                <tr className="bg-page text-xs text-text-label">
                  {(
                    [
                      ["order", "w-[12%]"],
                      ["placed", "w-[13%]"],
                      ["items", "w-[31%]"],
                      ["packages", "w-[10%]"],
                      ["total", "w-[11%] text-end"],
                      ["status", "w-[16%]"],
                    ] as const
                  ).map(([col, cls]) => (
                    <th
                      key={col}
                      scope="col"
                      className={cn(
                        "border-b border-line-card px-4 py-3 text-start font-semibold",
                        cls,
                      )}
                    >
                      {t(`cols.${col}`)}
                    </th>
                  ))}
                  <th scope="col" className="w-[7%] border-b border-line-card">
                    <span className="sr-only">{t("details")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {rows.map(({ order, first, more }) => (
                    <motion.tr
                      key={order.number}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="border-b border-line-divider last:border-0"
                    >
                      <th scope="row" className="px-4 py-3.5 text-start font-bold">
                        <Link
                          href={`/account/orders/${order.number}`}
                          dir="ltr"
                          className="hover:text-brand"
                        >
                          {order.number}
                        </Link>
                      </th>
                      <td className="px-4 py-3.5 text-text-support">
                        {formatDate(order.createdAt, locale)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="flex items-center gap-3">
                          <Thumbs order={order} max={2} />
                          <span className="min-w-0 leading-[1.35]">
                            <span className="block font-semibold">{first}</span>
                            <bdi className="block text-xs text-text-label">{more}</bdi>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-text-support">
                        {t("packages", {
                          count: order.packages.length,
                          n: n(order.packages.length),
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <Price cents={order.totalCents} className="font-bold" />
                      </td>
                      <td className="px-4 py-3.5">
                        <OrderPill status={order.status} />
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <Link
                          href={`/account/orders/${order.number}`}
                          aria-label={t("detailsOf", { order: order.number })}
                          className="inline-flex size-9 items-center justify-center rounded-[10px] border border-line-control hover:border-text-label"
                        >
                          <ChevronRight
                            className="size-4 rtl:-scale-x-100"
                            strokeWidth={2}
                            aria-hidden
                          />
                        </Link>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            <AnimatePresence initial={false}>
              {rows.map(({ order, first, more }) => (
                <motion.li
                  key={order.number}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <Link
                    href={`/account/orders/${order.number}`}
                    className={cn(card, "flex flex-col gap-3 p-4")}
                  >
                    <span className="flex items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <b dir="ltr" className="block text-[15px]">
                          {order.number}
                        </b>
                        <span className="text-[12.5px] text-text-label">
                          {formatDate(order.createdAt, locale, { day: "numeric", month: "short" })}{" "}
                          ·{" "}
                          {t("packages", {
                            count: order.packages.length,
                            n: n(order.packages.length),
                          })}
                        </span>
                      </span>
                      <OrderPill status={order.status} />
                    </span>
                    <span className="flex items-center gap-3">
                      <Thumbs order={order} max={2} className="size-11 rounded-[12px]" />
                      <span className="min-w-0 flex-1 text-[13.5px] leading-4.75">
                        <b className="block truncate">{first}</b>
                        <bdi className="block truncate text-[12.5px] text-text-label">{more}</bdi>
                      </span>
                      <Price cents={order.totalCents} className="text-sm font-bold" />
                    </span>
                  </Link>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}
    </>
  );
}
