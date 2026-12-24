"use client";

import { Clock, Package } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import { useAutoProcessing } from "@/modules/orders/use-orders";
import { type PackageTab, useSellerMutation, useSellerPackages } from "@/modules/seller/use-seller";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { type Status, StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";

type SellerPackage = components["schemas"]["SellerPackage"];
const TABS: PackageTab[] = ["to_handle", "on_the_way", "done"];
const PILL: Record<SellerPackage["status"], Status> = {
  paid: "paid",
  checking: "checking",
  sending: "sending",
  delivered: "delivered",
  return_requested: "returnRequested",
  returned: "returned",
  cancelled: "cancelled",
};

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** "iPhone 16, 128 GB × 1", and "+ 1 more" for a package with more lines. */
function useItems() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  return (p: SellerPackage) => {
    const first = p.items[0]!;
    const name = [first.title, ...first.options.map((o) => o.value)].join(", ");
    const more =
      p.items.length > 1 ? ` ${t("andMore", { n: formatNumber(p.items.length - 1, locale) })}` : "";
    return `${name} × ${formatNumber(first.quantity, locale)}${more}`;
  };
}

/** What buyers ordered from the store, with the two steps a seller takes (A v2 · Packages). */
export function PackagesView() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [tab, setTab] = useState<PackageTab>("to_handle");
  const [page, setPage] = useState(1);
  const { data } = useSellerPackages(tab, page);
  const auto = useAutoProcessing().data;
  const pick = (next: PackageTab) => (setTab(next), setPage(1));
  const count = (k: PackageTab) => formatNumber(data?.counts[k] ?? 0, locale);
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("pages.packages")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("packagesSub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("packagesSubShort")}</span>
      </div>

      <Segmented
        aria-label={t("packageGroups")}
        value={tab}
        onValueChange={(v) => pick(v as PackageTab)}
        className="md:hidden"
        options={TABS.map((k) => ({ value: k, label: `${t(`packageTabs.${k}`)} ${count(k)}` }))}
      />

      {auto?.on && (
        <div className="flex items-start gap-2.5 rounded-xl bg-surface px-4 py-3 text-[13px] leading-normal text-text-body max-md:rounded-3xl md:border md:border-line-card">
          <Clock
            className="mt-0.5 size-4 flex-none text-text-label"
            strokeWidth={1.8}
            aria-hidden
          />
          <span>{t("demoMoves", { n: formatNumber(auto.seconds, locale) })}</span>
        </div>
      )}

      <div
        role="group"
        aria-label={t("packageGroups")}
        className="flex flex-wrap gap-2 max-md:hidden"
      >
        {TABS.map((k) => (
          <Chip key={k} pressed={tab === k} count={count(k)} onClick={() => pick(k)}>
            {t(`packageTabs.${k}`)}
          </Chip>
        ))}
      </div>

      {!data ? (
        <Skeleton className="h-80 rounded-2xl max-md:rounded-3xl" />
      ) : data.packages.length === 0 ? (
        <EmptyState
          icon={<Package strokeWidth={1.8} />}
          title={t(`packageEmpty.${tab}`)}
          text={t("packageEmptyText")}
          action={null}
        />
      ) : (
        <>
          <PackagesTable rows={data.packages} />
          <div className="flex flex-col gap-3 md:hidden">
            {data.packages.map((p) => (
              <PackageCard key={p.id} pkg={p} />
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-center gap-3 text-[13px] text-text-label">
              <Button
                variant="white"
                size="44"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {t("previous")}
              </Button>
              {t("pageOf", {
                page: formatNumber(page, locale),
                pages: formatNumber(pages, locale),
              })}
              <Button
                variant="white"
                size="44"
                disabled={page === pages}
                onClick={() => setPage(page + 1)}
              >
                {t("next")}
              </Button>
            </div>
          )}
        </>
      )}

      <p className="text-[12.5px] text-text-label">{t("returnsNote")}</p>
    </>
  );
}

/** Start checking (Paid) or Mark as sent (Checking); nothing once it has left. */
function NextStep({ pkg, className }: { pkg: SellerPackage; className?: string }) {
  const t = useTranslations("Seller");
  const move = useSellerMutation((status: "checking" | "sending") =>
    api.POST("/api/seller/packages/{id}/status", {
      params: { path: { id: pkg.id } },
      body: { status },
    }),
  );
  if (!pkg.next) {
    return pkg.status === "sending" ? (
      <span className={cn("text-[12.5px] text-text-label", className)}>{t("withCourier")}</span>
    ) : null;
  }
  const next = pkg.next;
  return (
    <Button
      size="44"
      disabled={move.isPending}
      className={cn("h-9 px-3.5 text-[13px]", className)}
      onClick={() =>
        move.mutate(next, {
          onSuccess: () =>
            notify.success(
              t(next === "checking" ? "nowChecking" : "nowSent", { label: pkg.label }),
            ),
          onError: () => notify.error(t("movedOn")),
        })
      }
    >
      {t(next === "checking" ? "startChecking" : "markSent")}
    </Button>
  );
}

function PackagesTable({ rows }: { rows: SellerPackage[] }) {
  const t = useTranslations("Seller");
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const items = useItems();
  return (
    <div className={cn(card, "relative overflow-x-auto max-md:hidden")}>
      <table className="w-full min-w-215 text-[13.5px]">
        <thead>
          <tr className="bg-page text-xs text-text-label">
            {(
              [
                ["package", "w-[15%]"],
                ["buyer", "w-[14%]"],
                ["items", "w-[31%]"],
                ["total", "w-[11%] text-end"],
                ["status", "w-[13%]"],
                ["next", "w-[16%]"],
              ] as const
            ).map(([col, cls]) => (
              <th
                key={col}
                scope="col"
                className={cn("border-b border-line-card px-4 py-3 text-start font-semibold", cls)}
              >
                {t(`cols.${col}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {rows.map((p) => (
              <motion.tr
                key={p.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="border-b border-line-divider last:border-0"
              >
                <th scope="row" className="px-4 py-3.5 text-start">
                  <span dir="ltr" className="block font-bold">
                    {p.label}
                  </span>
                  <span className="block text-xs font-medium text-text-label">
                    {formatDate(p.placedAt, locale, {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </th>
                <td className="px-4 py-3.5">
                  <span className="block font-semibold">{p.buyer}</span>
                  <span className="block text-xs text-text-label">{p.city}</span>
                </td>
                <td className="px-4 py-3.5">
                  <span className="flex items-center gap-2.5">
                    <LineImage line={p.items[0]!} className="size-10 rounded-[10px]" />
                    <span className="leading-[1.35]">{items(p)}</span>
                  </span>
                </td>
                <td className="px-4 py-3.5 text-end">
                  <Price cents={p.itemsTotalCents} className="font-bold" />
                </td>
                <td className="px-4 py-3.5">
                  <StatusPill status={PILL[p.status]}>{orders(`status.${p.status}`)}</StatusPill>
                </td>
                <td className="px-4 py-3.5">
                  <NextStep pkg={p} />
                </td>
              </motion.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
    </div>
  );
}

function PackageCard({ pkg: p }: { pkg: SellerPackage }) {
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const items = useItems();
  return (
    <article className="flex flex-col gap-3 rounded-3xl bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <span>
          <b dir="ltr" className="block text-[14.5px]">
            {p.label}
          </b>
          <span className="text-[12.5px] text-text-label">
            {formatDate(p.placedAt, locale, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </span>
        <StatusPill status={PILL[p.status]}>{orders(`status.${p.status}`)}</StatusPill>
      </div>
      <div className="flex items-center gap-3">
        <LineImage line={p.items[0]!} className="size-13 rounded-[14px]" />
        <span className="min-w-0 flex-1">
          <b className="block text-[13.5px] leading-[1.35]">{items(p)}</b>
          <span className="text-[12.5px] text-text-label">
            {[p.buyer, p.city].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Price cents={p.itemsTotalCents} className="font-extrabold" />
      </div>
      <NextStep pkg={p} className="h-13 w-full text-[14.5px]" />
    </article>
  );
}
