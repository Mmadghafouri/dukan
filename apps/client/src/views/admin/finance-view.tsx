"use client";

import { Banknote, Clock, Landmark, ScrollText, Tag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  type AdminFinance,
  type LedgerType,
  useAdminDashboard,
  useAdminDiscounts,
  useAdminFinance,
  useAdminSettings,
} from "@/modules/admin/use-admin";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { Figure } from "@/views/seller/dashboard-view";
import { card, mcard, PageHead, Pager, panel, range, th, useN } from "./admin-parts";

type Entry = AdminFinance["ledger"]["entries"][number];
const TYPES = [
  "all",
  "commission",
  "seller_earning",
  "order_payment",
  "refund",
  "withdrawal",
  "discount_cost",
  "deposit",
] as const satisfies (LedgerType | "all")[];
const TOP = 5;

const typeClass: Record<LedgerType, string> = {
  commission: "bg-ink text-surface",
  seller_earning: "bg-pill-navy text-pill-navy-text",
  order_payment: "bg-pill-grey text-pill-grey-text",
  refund: "bg-pill-red text-pill-red-text",
  withdrawal: "bg-pill-green text-pill-green-text",
  discount_cost: "bg-tile-violet text-tile-violet-ink",
  deposit: "bg-pill-grey text-pill-grey-text",
  adjustment: "bg-pill-grey text-pill-grey-text",
};

function TypePill({ type }: { type: LedgerType }) {
  const t = useTranslations("Admin");
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold whitespace-nowrap max-md:text-[11.5px]",
        typeClass[type],
      )}
    >
      {t(`finance.types.${type}`)}
    </span>
  );
}

/** Platform money: four figures, where it went, commission by seller and the ledger. */
export function FinanceView() {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const [type, setType] = useState<(typeof TYPES)[number]>("all");
  const [page, setPage] = useState(1);
  const { data } = useAdminFinance({ type, page });
  const payouts = useAdminDashboard().data?.waiting.withdrawals;
  const percent = useAdminSettings().data?.settings.commissionPercent;
  const uses = useAdminDiscounts().data?.codes.reduce((s, c) => s + c.usedCount, 0);
  const price = (cents: number) => formatPrice(cents, locale);

  if (!data) {
    return (
      <div className="flex flex-col gap-5 max-md:gap-3">
        <PageHead title={t("pages.finance")} sub={t("finance.sub")} note={t("finance.note")} />
        <div className="grid grid-cols-4 gap-3.5 max-md:grid-cols-2 max-md:gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl max-md:h-24 max-md:rounded-3xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      </div>
    );
  }

  const f = data.figures;
  const ledger = data.ledger;
  const top = data.commissionBySeller.slice(0, TOP);
  const rest = data.commissionBySeller.slice(TOP);
  const max = Math.max(1, ...top.map((s) => s.cents));
  const pct = percent === undefined ? "" : n(percent);
  const flow = [
    { label: t("finance.flow.sales"), note: t("finance.flow.salesNote"), cents: f.salesCents },
    {
      label: t("finance.flow.sellers", { n: percent === undefined ? "" : n(100 - percent) }),
      note: t("finance.flow.sellersNote"),
      cents: f.sellerEarningsCents,
    },
    {
      label: t("finance.flow.commission", { n: pct }),
      note: t("finance.flow.commissionNote"),
      cents: f.commissionCents,
    },
    {
      label: t("finance.flow.discounts"),
      note: t("finance.flow.discountsNote"),
      cents: -f.discountCostCents,
    },
    {
      label: t("finance.flow.refunds"),
      note: t("finance.flow.refundsNote"),
      cents: f.refundsCents,
      desktop: true,
    },
  ];
  const shown =
    ledger.total === 0
      ? t("finance.none")
      : t("finance.shown", {
          ...Object.fromEntries(
            Object.entries(range(page, ledger.pageSize, ledger.total)).map(([k, v]) => [k, n(v)]),
          ),
          total: n(ledger.total),
        });
  const figures = [
    {
      Icon: Tag,
      dark: true,
      label: t("finance.commission"),
      cents: f.commissionCents,
      sub: t("finance.ofSales", { n: pct, amount: price(f.salesCents) }),
      short: t("finance.ofSalesShort", { n: pct, amount: price(f.salesCents) }),
    },
    {
      Icon: Landmark,
      label: t("finance.paidOut"),
      cents: f.paidOutCents,
      sub: t("finance.paidOutSub", { count: f.paidOut, n: n(f.paidOut) }),
      short: t("finance.withdrawals", { count: f.paidOut, n: n(f.paidOut) }),
    },
    {
      Icon: Clock,
      label: t("waitingPayouts"),
      cents: payouts?.cents ?? 0,
      sub: t("finance.requests", { count: payouts?.n ?? 0, n: n(payouts?.n ?? 0) }),
      short: t("finance.requests", { count: payouts?.n ?? 0, n: n(payouts?.n ?? 0) }),
      action: (
        <Link href="/admin/requests" className="font-bold text-brand-text">
          {t("requests.payOut")}
        </Link>
      ),
    },
    {
      Icon: Banknote,
      label: t("finance.discountCost"),
      cents: f.discountCostCents,
      sub: uses === undefined ? "" : t("finance.uses", { count: uses, n: n(uses) }),
      short: uses === undefined ? "" : t("finance.usesShort", { count: uses, n: n(uses) }),
      action: (
        <Link href="/admin/discounts" className="font-bold text-brand-text">
          {t("finance.codes")}
        </Link>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead title={t("pages.finance")} sub={t("finance.sub")} note={t("finance.note")} />

      <div className="grid grid-cols-4 gap-3.5 max-md:hidden">
        {figures.map((x) => (
          <Figure
            key={x.label}
            dark={x.dark}
            Icon={x.Icon}
            label={x.label}
            value={<Price cents={x.cents} />}
            sub={x.sub}
            action={x.action}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5 md:hidden">
        {figures.map((x) => (
          <div key={x.label} className={cn(mcard, "flex min-w-0 flex-col gap-0.5 p-3.5")}>
            <span className="text-[12.5px] text-text-label">{x.label}</span>
            <b className="text-[19px] tabular-nums">
              <Price cents={x.cents} />
            </b>
            <span className="truncate text-xs text-text-label">{x.short}</span>
          </div>
        ))}
      </div>
      {!!payouts?.n && (
        <Link
          href="/admin/requests"
          className={cn(buttonVariants({ variant: "ink", size: "48" }), "rounded-2xl md:hidden")}
        >
          <Landmark className="size-4.5" strokeWidth={1.8} aria-hidden />
          {t("finance.review", { count: payouts.n, n: n(payouts.n) })}
        </Link>
      )}

      <div className="grid grid-cols-2 items-stretch gap-5 max-md:grid-cols-1 max-md:gap-3">
        <section className={cn(panel, "flex flex-col gap-3 px-5 py-4.5 max-md:p-4")}>
          <h2 className="text-lg font-extrabold tracking-tight max-md:text-base">
            {t("finance.where")}
          </h2>
          {flow.map((r) => (
            <div
              key={r.label}
              className={cn(
                "flex items-center justify-between gap-3",
                r.desktop && "max-md:hidden",
              )}
            >
              <span className="text-[13.5px] font-medium">
                {r.label}
                <span className="block text-xs font-normal text-text-label">{r.note}</span>
              </span>
              <b className="text-sm tabular-nums">
                {r.cents < 0 ? "−" : ""}
                <Price cents={Math.abs(r.cents)} />
              </b>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-line-card pt-3">
            <span className="text-[13.5px] font-bold max-md:text-[15px]">
              {t("finance.flow.net")}
              <span className="block text-xs font-normal text-text-label">
                {t("finance.flow.netNote")}
              </span>
            </span>
            <b className="text-lg tabular-nums max-md:text-[17px]">
              <Price cents={f.platformNetCents} />
            </b>
          </div>
        </section>

        <section className={cn(panel, "flex flex-col gap-3 px-5 py-4.5 max-md:p-4")}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight max-md:text-base">
              {t("finance.bySeller")}
            </h2>
            {data.commissionBySeller.length > 0 && (
              <span className="text-[13px] text-text-label">
                {t("finance.topOf", { top: n(top.length), all: n(data.commissionBySeller.length) })}
              </span>
            )}
          </div>
          {top.length === 0 && (
            <p className="text-[13.5px] text-text-label">{t("finance.noCommission")}</p>
          )}
          {top.map((s) => (
            <div
              key={s.store}
              className="grid grid-cols-[120px_minmax(0,1fr)_84px] items-center gap-3 text-[13.5px] max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:text-[13px]"
            >
              <b className="truncate font-semibold max-md:font-bold">{s.store}</b>
              <span className="h-1.5 overflow-hidden rounded-full bg-line-divider max-md:order-last max-md:col-span-2">
                <span
                  className="block h-full rounded-full bg-ink transition-[width] duration-500 ease-out"
                  style={{ width: `${(s.cents / max) * 100}%` }}
                />
              </span>
              <b className="text-end tabular-nums max-md:font-normal">
                <Price cents={s.cents} />
              </b>
            </div>
          ))}
          {rest.length > 0 && (
            <span className="mt-auto border-t border-line-divider pt-2.5 text-[12.5px] text-text-label">
              {t("finance.others", {
                count: rest.length,
                n: n(rest.length),
                amount: price(rest.reduce((s, r) => s + r.cents, 0)),
              })}
            </span>
          )}
        </section>
      </div>

      <section className={cn(card, "overflow-hidden max-md:contents")}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-card px-4 py-3.5 max-md:-mx-5 max-md:mt-2 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:border-0 max-md:px-5 max-md:py-0">
          <h2 className="me-2 text-[15px] font-bold max-md:hidden">{t("finance.ledger")}</h2>
          {TYPES.map((k) => (
            <Chip
              key={k}
              pressed={type === k}
              onClick={() => {
                setType(k);
                setPage(1);
              }}
            >
              {t(k === "all" ? "orders.all" : `finance.types.${k}`)}
            </Chip>
          ))}
        </div>
        {ledger.entries.length === 0 ? (
          <EmptyState
            className="max-md:rounded-3xl max-md:bg-surface"
            icon={<ScrollText strokeWidth={1.6} />}
            title={t("finance.noEntries")}
            text={t("finance.noEntriesText")}
            action={
              <Button variant="white" size="44" onClick={() => setType("all")}>
                {t("clearFilters")}
              </Button>
            }
          />
        ) : (
          <>
            <table className="w-full table-fixed text-[13.5px] max-md:hidden">
              <thead className="bg-page">
                <tr>
                  <th scope="col" className={cn(th, "w-[15%]")}>
                    {t("finance.cols.when")}
                  </th>
                  <th scope="col" className={cn(th, "w-[15%]")}>
                    {t("finance.cols.type")}
                  </th>
                  <th scope="col" className={cn(th, "w-[32%]")}>
                    {t("finance.cols.for")}
                  </th>
                  <th scope="col" className={cn(th, "w-[14%]")}>
                    {t("finance.cols.wallet")}
                  </th>
                  <th scope="col" className={cn(th, "w-[12%] text-end")}>
                    {t("finance.cols.amount")}
                  </th>
                  <th scope="col" className={cn(th, "w-[12%] text-end")}>
                    {t("finance.cols.balance")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {ledger.entries.map((e) => (
                  <LedgerRow key={e.id} entry={e} />
                ))}
              </tbody>
            </table>
            <div className={cn(mcard, "flex flex-col px-4 py-1 md:hidden")}>
              {ledger.entries.map((e) => (
                <LedgerItem key={e.id} entry={e} />
              ))}
            </div>
            <Pager
              page={page}
              pageSize={ledger.pageSize}
              total={ledger.total}
              shown={shown}
              onPage={setPage}
            />
          </>
        )}
      </section>
    </div>
  );
}

/** "Order SA-10482 · Karimi Tech package", the wallet's name and the signed amount. */
function useEntry(e: Entry) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const { ref } = e;
  const about =
    ref.kind === "package" && ref.order
      ? t("finance.for.package", { order: ref.order, store: ref.store ?? "" })
      : ref.kind === "order" && ref.order
        ? t("finance.for.order", { order: ref.order })
        : t(
            `finance.for.${ref.kind === "package" || ref.kind === "order" ? "order_gone" : ref.kind}`,
          );
  return {
    about,
    when: formatDate(e.at, locale, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }),
    wallet: e.wallet.kind === "platform" ? t("finance.platform") : e.wallet.name,
    amount: `${e.amountCents > 0 ? "+" : "−"}${formatPrice(Math.abs(e.amountCents), locale)}`,
    balance:
      formatPrice(e.balanceAfterCents, locale) +
      (e.bucket === "pending" ? ` · ${t("finance.pending")}` : ""),
  };
}

function LedgerRow({ entry: e }: { entry: Entry }) {
  const x = useEntry(e);
  return (
    <tr className="border-b border-line-divider last:border-0">
      <td className="px-4 py-3.5 whitespace-nowrap text-text-support tabular-nums">{x.when}</td>
      <td className="px-4 py-3.5">
        <TypePill type={e.type} />
      </td>
      <td className="px-4 py-3.5">
        <span className="block truncate">{x.about}</span>
      </td>
      <td className="px-4 py-3.5 text-text-support">
        <span className="block truncate">{x.wallet}</span>
      </td>
      <td
        className={cn(
          "px-4 py-3.5 text-end font-bold tabular-nums",
          e.amountCents > 0 && "text-success-text",
        )}
        dir="ltr"
      >
        {x.amount}
      </td>
      <td className="px-4 py-3.5 text-end text-text-support tabular-nums">{x.balance}</td>
    </tr>
  );
}

function LedgerItem({ entry: e }: { entry: Entry }) {
  const t = useTranslations("Admin");
  const x = useEntry(e);
  return (
    <div className="flex flex-col gap-1 border-t border-line-divider py-3 first:border-0">
      <div className="flex items-center justify-between gap-2">
        <TypePill type={e.type} />
        <b
          className={cn("text-[15px] tabular-nums", e.amountCents > 0 && "text-success-text")}
          dir="ltr"
        >
          {x.amount}
        </b>
      </div>
      <span className="text-[13px] leading-[18px]">{x.about}</span>
      <span className="text-[12.5px] text-text-label tabular-nums">
        {t("finance.itemLine", { when: x.when, wallet: x.wallet, balance: x.balance })}
      </span>
    </div>
  );
}
