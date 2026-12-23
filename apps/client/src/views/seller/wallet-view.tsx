"use client";

import { Banknote, CircleDollarSign, Clock, Landmark, Percent, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useSellerMutation, useSellerWallet } from "@/modules/seller/use-seller";
import { centsToDollars, dollarsToCents } from "@/modules/wallet/dollars";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { Skeleton } from "@/ui/skeleton";
import { type Status, StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";

type SellerWallet = NonNullable<ReturnType<typeof useSellerWallet>["data"]>;
type Sale = SellerWallet["sales"][number];
const MIN = 2000;
const FILTERS = ["all", "pending", "available", "reversed"] as const;
type Filter = (typeof FILTERS)[number];
const SALE_PILL: Record<Sale["state"], Status> = {
  pending: "pending",
  available: "available",
  reversed: "reversed",
};
const PAYOUT_PILL = { pending: "pending", paid_out: "paidOut", rejected: "rejected" } as const;

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** Balances, payouts and what each sale earned (A v2 · Seller wallet, M-Sell-Wallet). */
export function WalletView() {
  const t = useTranslations("Seller");
  const { data: wallet } = useSellerWallet();

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("walletTitle")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("walletSub")}</p>
        </div>
      </div>
      {!wallet ? (
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-34 rounded-2xl max-md:rounded-3xl" />
          <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
        </div>
      ) : (
        <>
          <Figures wallet={wallet} />
          <div className="flex flex-wrap items-start gap-5 max-md:flex-col max-md:flex-nowrap max-md:items-stretch max-md:gap-3">
            <Sales sales={wallet.sales} />
            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 max-md:order-first max-md:gap-3">
              <Withdraw availableCents={wallet.availableCents} />
              <div className="max-md:hidden">
                <Payouts withdrawals={wallet.withdrawals} />
              </div>
            </div>
          </div>
          {/* Last on mobile, as in M-Sell-Wallet */}
          <div className="md:hidden">
            <Payouts withdrawals={wallet.withdrawals} />
          </div>
        </>
      )}
    </>
  );
}

function Figures({ wallet }: { wallet: SellerWallet }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const percent = wallet.sales[0]?.commissionPercent;
  const figures = [
    {
      Icon: Clock,
      label: t("pending"),
      cents: wallet.pendingCents,
      sub: t("pendingSub"),
    },
    {
      Icon: Percent,
      label: t("commissionIn"),
      cents: wallet.month.commissionCents,
      sub:
        percent === undefined
          ? ""
          : t("ofSales", {
              n: formatNumber(percent, locale),
              sales: formatPrice(wallet.month.salesCents, locale),
            }),
    },
    {
      Icon: Banknote,
      label: t("paidOutYear"),
      cents: wallet.paidOutThisYearCents,
      sub: t("simulatedPayouts"),
      desktop: true,
    },
  ];
  return (
    <div className="grid grid-cols-4 gap-3.5 max-lg:grid-cols-2 max-md:gap-2.5">
      <section className="flex flex-col gap-2.5 rounded-2xl bg-ink p-4.5 text-surface max-md:col-span-2 max-md:gap-1 max-md:rounded-3xl">
        <span className="flex items-center gap-2 text-[13px] text-surface/75 max-md:text-[12.5px]">
          <CircleDollarSign className="size-4 max-md:hidden" strokeWidth={1.8} aria-hidden />
          {t("availableToWithdraw")}
        </span>
        <Price
          cents={wallet.availableCents}
          className="text-[30px] font-extrabold tracking-[-0.02em] max-md:text-[32px]"
        />
        <a
          href="#withdraw"
          className="flex h-9 items-center gap-1.5 self-start rounded-[10px] bg-brand px-3.5 text-[13px] font-bold hover:bg-brand-deep max-md:hidden"
        >
          <Wallet className="size-4" strokeWidth={1.8} aria-hidden />
          {t("withdraw")}
        </a>
        <span className="text-[12.5px] text-surface/75 md:hidden">{t("unlockNote")}</span>
      </section>
      {figures.map(({ Icon, label, cents, sub, desktop }) => (
        <section
          key={label}
          className={cn(
            card,
            "flex flex-col gap-2.5 p-4.5 max-md:gap-0.5 max-md:p-3.5",
            desktop && "max-md:hidden",
          )}
        >
          <span className="flex items-center gap-2 text-[13px] text-text-label max-md:text-[12.5px]">
            <Icon className="size-4 max-md:hidden" strokeWidth={1.8} aria-hidden />
            {label}
          </span>
          <Price
            cents={cents}
            className="text-[26px] font-extrabold tracking-[-0.02em] max-md:text-xl"
          />
          <span className="text-[12.5px] text-text-label max-md:text-xs">{sub}</span>
        </section>
      ))}
    </div>
  );
}

/** Pending until the return window ends (with its date once delivered), then available. */
function SaleNote({ sale }: { sale: Sale }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  if (sale.state === "reversed") return <>{t("saleNotes.reversed")}</>;
  if (sale.state === "available") return <>{t("saleNotes.available")}</>;
  return sale.availableAt ? (
    <>
      {t("saleNotes.availableOn", {
        date: formatDate(sale.availableAt, locale, { day: "numeric", month: "short" }),
      })}
    </>
  ) : (
    <>{t("saleNotes.untilDelivery")}</>
  );
}

function Sales({ sales }: { sales: Sale[] }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [filter, setFilter] = useState<Filter>("all");
  const rows = sales.filter((s) => filter === "all" || s.state === filter);
  const count = (f: Filter) =>
    formatNumber(sales.filter((s) => f === "all" || s.state === f).length, locale);
  const short = (d: string) => formatDate(d, locale, { day: "numeric", month: "short" });
  const percent = sales[0]?.commissionPercent ?? 5;

  return (
    <section className={cn(card, "min-w-0 flex-[999_1_520px] overflow-hidden max-md:contents")}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4.5 pb-3.5 max-md:p-0">
        <div>
          <h2 className="text-lg font-bold max-md:text-base max-md:font-extrabold">
            {t("perSale")}
          </h2>
          <span className="text-[12.5px] text-text-label max-md:hidden">
            {t("perSaleSub", { n: formatNumber(percent, locale) })}
          </span>
        </div>
        <div
          role="group"
          aria-label={t("filterSales")}
          className="flex flex-wrap gap-2 max-md:-mx-5 max-md:w-[calc(100%+2.5rem)] max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
        >
          {FILTERS.map((f) => (
            <Chip key={f} pressed={filter === f} count={count(f)} onClick={() => setFilter(f)}>
              {t(`saleFilters.${f}`)}
            </Chip>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="border-t border-line-divider px-5 py-8 text-center text-[13.5px] text-text-label max-md:rounded-3xl max-md:border-0 max-md:bg-surface">
          {t("noSales")}
        </p>
      ) : (
        <>
          <div className="relative overflow-x-auto max-md:hidden">
            <table className="w-full min-w-150 text-[13.5px]">
              <thead>
                <tr className="bg-page text-xs text-text-label">
                  {(
                    [
                      ["package", "w-[20%]"],
                      ["sale", "w-[15%] text-end"],
                      ["fee", "w-[15%] text-end"],
                      ["shipping", "w-[13%] text-end"],
                      ["youGet", "w-[14%] text-end"],
                      ["state", "w-[23%]"],
                    ] as const
                  ).map(([col, cls]) => (
                    <th
                      key={col}
                      scope="col"
                      className={cn(
                        "border-y border-line-card px-4 py-3 text-start font-semibold",
                        cls,
                      )}
                    >
                      {t(`cols.${col}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.packageId} className="border-b border-line-divider last:border-0">
                    <th scope="row" className="px-4 py-3 text-start">
                      <span dir="ltr" className="block font-bold">
                        {s.label}
                      </span>
                      <span className="block text-xs font-medium text-text-label">
                        {short(s.date)}
                      </span>
                    </th>
                    <td className="px-4 py-3 text-end">
                      <Price cents={s.itemsTotalCents} />
                    </td>
                    <td className="px-4 py-3 text-end text-text-support">
                      <bdi dir="ltr" className="tabular-nums">
                        −{formatPrice(s.commissionCents, locale)}
                      </bdi>
                    </td>
                    <td className="px-4 py-3 text-end text-text-support">
                      <Price cents={s.shippingCents} />
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Price
                        cents={s.netCents}
                        className={cn(
                          "font-bold",
                          s.state === "available" && "text-success-text",
                          s.state === "reversed" && "text-error-text line-through",
                        )}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-2">
                        <StatusPill status={SALE_PILL[s.state]}>
                          {t(`saleFilters.${s.state}`)}
                        </StatusPill>
                        <span className="text-xs whitespace-nowrap text-text-label">
                          <SaleNote sale={s} />
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col rounded-3xl bg-surface px-4 py-1 md:hidden">
            {rows.map((s, i) => (
              <div
                key={s.packageId}
                className={cn(
                  "flex items-center gap-3 py-3",
                  i > 0 && "border-t border-line-divider",
                )}
              >
                <span className="min-w-0 flex-1">
                  <b dir="ltr" className="block text-[14px]">
                    {s.label}
                  </b>
                  <span className="text-xs text-text-label">
                    {t("saleLine", {
                      date: short(s.date),
                      sale: formatPrice(s.itemsTotalCents, locale),
                      fee: formatPrice(s.commissionCents, locale),
                    })}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-0.5">
                  <Price
                    cents={s.netCents}
                    className={cn(
                      "font-extrabold",
                      s.state === "available" && "text-success-text",
                      s.state === "reversed" && "text-error-text line-through",
                    )}
                  />
                  <span className="text-[11.5px] text-text-label">
                    <SaleNote sale={s} />
                  </span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Withdraw({ availableCents }: { availableCents: number }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [amount, setAmount] = useState(availableCents >= MIN ? centsToDollars(availableCents) : "");
  const [problem, setProblem] = useState("");
  const send = useSellerMutation((amountCents: number) =>
    api.POST("/api/seller/wallet/withdrawals", { body: { amountCents } }),
  );
  const money = (c: number) => formatPrice(c, locale);

  const request = () => {
    const cents = dollarsToCents(amount);
    if (cents === null || cents === 0) return setProblem(t("enterAmount"));
    if (cents < MIN) return setProblem(t("minPayout", { amount: money(MIN) }));
    if (cents > availableCents) return setProblem(t("upTo", { amount: money(availableCents) }));
    send.mutate(cents, {
      onSuccess: () => {
        notify.success(t("payoutRequested"));
        setAmount("");
      },
      onError: () => setProblem(t("payoutFailed")),
    });
  };

  return (
    <section
      id="withdraw"
      className={cn(card, "flex scroll-mt-24 flex-col gap-3.5 p-5 max-md:p-4")}
    >
      <h2 className="text-lg font-bold max-md:text-base max-md:font-extrabold">{t("withdraw")}</h2>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="payout-amount" className="text-[13px] font-semibold text-text-body">
          {t("amount")}
        </label>
        <div
          dir="ltr"
          className="flex h-11.5 items-center gap-2 rounded-md border border-line-control px-3.5 focus-within:border-ink max-md:h-13 max-md:rounded-lg max-md:border-0 max-md:bg-page"
        >
          <b>$</b>
          <input
            id="payout-amount"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            aria-invalid={!!problem}
            onChange={(e) => (setAmount(e.target.value), setProblem(""))}
            className="min-w-0 flex-1 bg-transparent text-[15px] font-bold tabular-nums outline-none"
          />
          <button
            type="button"
            onClick={() => (setAmount(centsToDollars(availableCents)), setProblem(""))}
            className="h-11 text-[13.5px] font-bold text-text-body hover:text-ink"
          >
            {t("all")}
          </button>
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-xl bg-page px-3.5 py-3">
        <Landmark className="size-4.5 flex-none text-text-support" strokeWidth={1.8} aria-hidden />
        <span className="text-[13px] leading-snug">
          <b className="block">{t("bankAccount")}</b>
          <span className="text-text-label">{t("simulatedPayout")}</span>
        </span>
      </div>
      <span className="text-[12.5px] text-text-label">{t("minHint", { amount: money(MIN) })}</span>
      {problem && (
        <div
          role="alert"
          className="rounded-md bg-error-tint px-3 py-2.5 text-[13px] font-semibold text-error-text"
        >
          {problem}
        </div>
      )}
      <Button onClick={request} disabled={send.isPending} className="max-md:h-13">
        {t("requestPayout")}
      </Button>
    </section>
  );
}

function Payouts({ withdrawals }: { withdrawals: SellerWallet["withdrawals"] }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  return (
    <section className={cn(card, "flex flex-col gap-1 px-5 py-4.5 max-md:px-4 max-md:py-3")}>
      <h2 className="mb-1 text-lg font-bold max-md:text-base max-md:font-extrabold">
        {t("payouts")}
      </h2>
      {withdrawals.length === 0 ? (
        <p className="text-[13.5px] text-text-label">{t("noPayouts")}</p>
      ) : (
        withdrawals.map((w) => (
          <div
            key={w.id}
            className="flex items-center justify-between gap-3 border-t border-line-divider py-3 first-of-type:border-0"
          >
            <span>
              <Price cents={w.amountCents} className="block font-bold" />
              <span className="text-xs text-text-label">
                {w.status === "rejected" && w.rejectReason
                  ? w.rejectReason
                  : formatDate(w.paidOutAt ?? w.createdAt, locale, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
              </span>
            </span>
            <StatusPill status={PAYOUT_PILL[w.status]}>{t(`payoutStates.${w.status}`)}</StatusPill>
          </div>
        ))
      )}
    </section>
  );
}
