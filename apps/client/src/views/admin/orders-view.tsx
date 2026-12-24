"use client";

import { ChevronRight, ReceiptText, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Price } from "@/components/price";
import { formatDate } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  type AdminOrders,
  type OrderState,
  useAdminDashboard,
  useAdminOrders,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { type PillTone, StatusPill } from "@/ui/status-pill";
import { card, mcard, PageHead, Pager, range, th, useN } from "./admin-parts";

type PackageStatus = AdminOrders["orders"][number]["packages"][number]["status"];
const STATES = [
  "all",
  "paid",
  "checking",
  "sending",
  "partly_delivered",
  "delivered",
  "return_requested",
  "returned",
  "cancelled",
] as const;

/** Each order and package status's pill colour; amber only for the waiting ones. */
export const toneOf: Record<OrderState | PackageStatus, PillTone> = {
  paid: "grey",
  checking: "amber",
  sending: "navy",
  partly_delivered: "navy",
  delivered: "green",
  cancelled: "red",
  return_requested: "amber",
  returned: "red",
};
const dotOf: Record<PillTone, string> = {
  grey: "bg-text-label",
  amber: "bg-amber",
  navy: "bg-navy",
  green: "bg-live",
  red: "bg-brand",
};

export function OrderPill({ status, className }: { status: OrderState; className?: string }) {
  const t = useTranslations("Orders");
  return (
    <StatusPill tone={toneOf[status]} className={cn("gap-1.5", className)}>
      <span aria-hidden className={cn("size-1.5 rounded-full", dotOf[toneOf[status]])} />
      {t(`status.${status}`)}
    </StatusPill>
  );
}

/** Every order with search and status filters (A2/M-Admin-Orders). */
export function OrdersView() {
  const t = useTranslations("Admin");
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const n = useN();
  const [typed, setTyped] = useState("");
  const q = useDeferredValue(typed.trim());
  const [status, setStatus] = useState<(typeof STATES)[number]>("all");
  const [page, setPage] = useState(1);
  const { data } = useAdminOrders({ q: q || undefined, status, page });
  const packages = useAdminDashboard().data?.packages;
  const allPackages = packages && Object.values(packages).reduce((a, b) => a + b, 0);
  const when = (iso: string) =>
    formatDate(iso, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const clear = () => {
    setTyped("");
    setStatus("all");
    setPage(1);
  };
  const totals =
    data && allPackages !== undefined
      ? { orders: n(data.counts.all), packages: n(allPackages) }
      : undefined;
  const shown = !data
    ? ""
    : data.total === 0
      ? t("orders.none")
      : t("orders.shown", {
          ...Object.fromEntries(
            Object.entries(range(page, data.pageSize, data.total)).map(([k, v]) => [k, n(v)]),
          ),
          total: n(data.total),
        });

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("pages.orders")}
        sub={totals && t("orders.sub", totals)}
        note={totals && t("orders.note", totals)}
        action={
          <label className="relative w-81 max-md:hidden">
            <Search
              className="absolute inset-y-0 start-3.5 my-auto size-4.5 text-text-label"
              strokeWidth={1.8}
              aria-hidden
            />
            <Input
              aria-label={t("orders.search")}
              placeholder={t("orders.search")}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setPage(1);
              }}
              className="ps-10"
            />
          </label>
        }
      />
      <label className="relative md:hidden">
        <Search
          className="absolute inset-y-0 start-3.5 my-auto size-4.5 text-text-label"
          strokeWidth={1.8}
          aria-hidden
        />
        <Input
          aria-label={t("orders.search")}
          placeholder={t("orders.searchShort")}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setPage(1);
          }}
          className="border-transparent ps-10"
        />
      </label>
      <div className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5">
        {STATES.map((s) => (
          <Chip
            key={s}
            pressed={status === s}
            count={data ? n(data.counts[s] ?? 0) : undefined}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
          >
            {s === "all" ? t("orders.all") : orders(`status.${s}`)}
          </Chip>
        ))}
      </div>

      {!data ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : data.orders.length === 0 ? (
        <EmptyState
          icon={<ReceiptText strokeWidth={1.6} />}
          title={t("orders.noMatch")}
          text={t("orders.noMatchText")}
          action={
            <Button variant="white" size="44" onClick={clear}>
              {t("clearFilters")}
            </Button>
          }
        />
      ) : (
        <>
          <section className={cn(card, "overflow-hidden max-md:hidden")}>
            <table className="w-full table-fixed text-[13.5px]">
              <thead className="bg-page">
                <tr>
                  <th scope="col" className={cn(th, "w-[16%]")}>
                    {t("cols.order")}
                  </th>
                  <th scope="col" className={cn(th, "w-[17%]")}>
                    {t("cols.buyer")}
                  </th>
                  <th scope="col" className={cn(th, "w-[31%]")}>
                    {t("cols.packages")}
                  </th>
                  <th scope="col" className={cn(th, "w-[12%] text-end")}>
                    {t("cols.total")}
                  </th>
                  <th scope="col" className={cn(th, "w-[16%]")}>
                    {t("cols.status")}
                  </th>
                  <th scope="col" className={cn(th, "w-[8%]")}>
                    <span className="sr-only">{t("open")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.number} className="border-b border-line-divider last:border-0">
                    <th scope="row" className="px-4 py-3 text-start align-top">
                      <Link
                        href={`/admin/orders/${o.number}`}
                        dir="ltr"
                        className="block font-bold hover:text-brand"
                      >
                        {o.number}
                      </Link>
                      <span className="text-xs font-normal text-text-label">
                        {when(o.placedAt)}
                      </span>
                    </th>
                    <td className="px-4 py-3 align-top font-semibold">{o.buyer}</td>
                    <td className="px-4 py-3 align-top">
                      <span className="text-xs text-text-label">
                        {t("orders.packages", {
                          count: o.packages.length,
                          n: n(o.packages.length),
                        })}
                      </span>
                      {o.packages.map((p, i) => (
                        <span key={i} className="flex items-center gap-1.5 text-[13px]">
                          <span
                            aria-hidden
                            className={cn("size-1.5 rounded-full", dotOf[toneOf[p.status]])}
                          />
                          <span className="truncate">{p.store}</span>
                          <span className="text-text-label">{orders(`status.${p.status}`)}</span>
                        </span>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-end align-top font-bold">
                      <Price cents={o.totalCents} />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <OrderPill status={o.status} />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <Link
                        href={`/admin/orders/${o.number}`}
                        aria-label={t("orders.openName", { number: o.number })}
                        className="ms-auto flex size-9 items-center justify-center rounded-md border border-line-control hover:border-text-label"
                      >
                        <ChevronRight
                          className="size-4 rtl:-scale-x-100"
                          strokeWidth={1.8}
                          aria-hidden
                        />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </section>

          <div className="flex flex-col gap-2.5 md:hidden">
            {data.orders.map((o) => (
              <Link
                key={o.number}
                href={`/admin/orders/${o.number}`}
                aria-label={t("orders.openName", { number: o.number })}
                className={cn(mcard, "flex flex-col gap-2 p-4")}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <b className="block" dir="ltr">
                      {o.number}
                    </b>
                    <span className="text-xs text-text-label">
                      {when(o.placedAt)} · {o.buyer}
                    </span>
                  </span>
                  <OrderPill status={o.status} />
                </span>
                {o.packages.map((p, i) => (
                  <span key={i} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate">{p.store}</span>
                    <span className="text-text-label">{orders(`status.${p.status}`)}</span>
                  </span>
                ))}
                <span className="flex items-center justify-between border-t border-line-divider pt-2 text-[13px] text-text-label">
                  {t("orders.packages", { count: o.packages.length, n: n(o.packages.length) })}
                  <Price cents={o.totalCents} className="text-[15px] font-bold text-ink" />
                </span>
              </Link>
            ))}
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
}
