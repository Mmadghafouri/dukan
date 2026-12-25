"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  CreditCard,
  LockKeyhole,
  Plus,
  RotateCcw,
  ShoppingBag,
  Wallet as WalletIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { dollarsToCents } from "@/modules/wallet/dollars";
import { type WalletEntry, useWallet } from "@/modules/wallet/use-wallet";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { Skeleton } from "@/ui/skeleton";

const QUICK = [2500, 5000, 10000, 25000];
const MIN = 500;
const MAX = 1_000_000;
const filters = ["all", "deposit", "payment", "refund"] as const;
type Filter = (typeof filters)[number];
type Kind = Exclude<Filter, "all">;

const kindOf = (e: WalletEntry): Kind =>
  e.type === "order_payment" ? "payment" : e.type === "refund" ? "refund" : "deposit";
const kindIcons = { payment: ShoppingBag, deposit: ArrowDownLeft, refund: RotateCcw };
const kindTiles = {
  payment: "bg-soft text-text-body",
  deposit: "bg-success-tint text-success-text",
  refund: "bg-navy-tint text-navy-text",
};

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** Balance, top-up and history (A v2 · Wallet, M-Wallet). */
export function WalletView() {
  const t = useTranslations("Wallet");
  const { data: wallet, isPending } = useWallet();

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("sub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("testMode")}</span>
      </div>

      {isPending || !wallet ? (
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-36 rounded-2xl max-md:rounded-3xl" />
          <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
        </div>
      ) : (
        <>
          <Totals wallet={wallet} />
          <div className="flex flex-wrap items-start gap-5 max-md:flex-col-reverse max-md:flex-nowrap max-md:items-stretch max-md:gap-3">
            <History entries={wallet.entries} />
            <Deposit />
          </div>
        </>
      )}
    </>
  );
}

function Totals({ wallet }: { wallet: NonNullable<ReturnType<typeof useWallet>["data"]> }) {
  const t = useTranslations("Wallet");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { totals } = wallet;
  const stats = [
    {
      Icon: ArrowDownLeft,
      label: t("deposited"),
      cents: totals.depositedCents,
      sub: t("deposits", { count: totals.deposits, n: n(totals.deposits) }),
    },
    {
      Icon: ShoppingBag,
      label: t("spent"),
      cents: totals.spentCents,
      sub: t("payments", { count: totals.payments, n: n(totals.payments) }),
    },
    {
      Icon: RotateCcw,
      label: t("refunded"),
      cents: totals.refundedCents,
      sub: t("refunds", { count: totals.refunds, n: n(totals.refunds) }),
    },
  ];
  return (
    <div className="grid grid-cols-4 gap-3.5 max-lg:grid-cols-2 max-md:grid-cols-1">
      <section className="flex flex-col gap-2.5 rounded-2xl bg-ink p-4.5 text-surface max-md:gap-1 max-md:rounded-3xl">
        <span className="flex items-center gap-2 text-[13px] text-surface/75 max-md:text-[12.5px]">
          <WalletIcon className="size-4 max-md:hidden" strokeWidth={1.8} aria-hidden />
          {t("balance")}
        </span>
        <Price
          cents={wallet.availableCents}
          className="text-[30px] font-extrabold tracking-[-0.02em] max-md:text-[32px]"
        />
        <a
          href="#deposit"
          className="flex h-9 items-center gap-1.5 self-start rounded-[10px] bg-brand px-3.5 text-[13px] font-bold hover:bg-brand-deep max-md:hidden"
        >
          <Plus className="size-4" strokeWidth={2} aria-hidden />
          {t("addMoney")}
        </a>
        <span className="text-[12.5px] text-surface/75 md:hidden">{t("useIt")}</span>
      </section>
      {stats.map(({ Icon, label, cents, sub }) => (
        <section key={label} className={cn(card, "flex flex-col gap-2.5 p-4.5 max-md:hidden")}>
          <span className="flex items-center gap-2 text-[13px] text-text-label">
            <Icon className="size-4" strokeWidth={1.8} aria-hidden />
            {label}
          </span>
          <Price cents={cents} className="text-[26px] font-extrabold tracking-[-0.02em]" />
          <span className="text-[12.5px] text-text-label">{sub}</span>
        </section>
      ))}
    </div>
  );
}

function History({ entries }: { entries: WalletEntry[] }) {
  const t = useTranslations("Wallet");
  const locale = useLocale() as Locale;
  const [filter, setFilter] = useState<Filter>("all");
  const rows = entries.filter((e) => filter === "all" || kindOf(e) === filter);

  const title = (e: WalletEntry) =>
    e.type === "order_payment"
      ? t("paid")
      : e.type === "refund"
        ? t(e.refundFor === "return" ? "refundReturn" : "refundCancel")
        : e.type === "deposit"
          ? t("deposit")
          : t("adjustment");
  const ref = (e: WalletEntry) =>
    e.orderNumber ? (
      <Link href={`/account/orders/${e.orderNumber}`} className="hover:text-brand" dir="ltr">
        {e.orderNumber}
      </Link>
    ) : e.type === "deposit" ? (
      t("cardTest")
    ) : (
      t("demoCredit")
    );
  const amount = (e: WalletEntry) => (
    <b
      dir="ltr"
      className={cn("tabular-nums", e.amountCents < 0 ? "text-ink" : "text-success-text")}
    >
      {e.amountCents < 0 ? "−" : "+"}
      {formatPrice(Math.abs(e.amountCents), locale)}
    </b>
  );

  return (
    <section
      className={cn(card, "min-w-0 flex-[999_1_520px] overflow-hidden max-md:flex-none max-md:p-4")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4.5 max-md:p-0 max-md:pb-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] max-md:text-base">
          <span className="max-md:hidden">{t("transactions")}</span>
          <span className="md:hidden">{t("history")}</span>
        </h2>
        <div
          role="group"
          aria-label={t("filter")}
          className="flex flex-wrap gap-1.5 max-md:w-full max-md:flex-nowrap max-md:overflow-x-auto"
        >
          {filters.map((f) => (
            <Chip key={f} pressed={filter === f} onClick={() => setFilter(f)}>
              {t(`filters.${f}`)}
            </Chip>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="border-t border-line-divider px-5 py-10 text-center text-[13.5px] text-text-label max-md:border-0 max-md:py-6">
          {t("none")}
        </p>
      ) : (
        <>
          <table className="w-full text-[13.5px] max-md:hidden">
            <thead>
              <tr className="bg-page text-start text-xs font-semibold text-text-label">
                {(["date", "description", "amount", "balanceAfter"] as const).map((col, i) => (
                  <th
                    key={col}
                    scope="col"
                    className={cn(
                      "border-y border-line-card px-4 py-3 font-semibold",
                      i < 2 ? "text-start" : "text-end",
                    )}
                  >
                    {t(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const Icon = kindIcons[kindOf(e)];
                return (
                  <tr key={e.id} className="border-b border-line-divider last:border-0">
                    <td className="px-4 py-3.5 text-text-support">
                      {formatDate(e.createdAt, locale)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="flex items-center gap-3">
                        <span
                          className={cn(
                            "flex size-8 flex-none items-center justify-center rounded-[10px]",
                            kindTiles[kindOf(e)],
                          )}
                        >
                          <Icon className="size-4" strokeWidth={1.8} aria-hidden />
                        </span>
                        <span className="leading-[1.35]">
                          <span className="block font-semibold">{title(e)}</span>
                          <span className="block text-xs text-text-label">{ref(e)}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-end">{amount(e)}</td>
                    <td className="px-4 py-3.5 text-end text-text-support">
                      <Price cents={e.balanceAfterCents} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="flex flex-col md:hidden">
            {rows.map((e) => {
              const Icon = kindIcons[kindOf(e)];
              return (
                <li
                  key={e.id}
                  className="flex items-center gap-3 border-t border-line-divider py-3 first:border-0"
                >
                  <span
                    className={cn(
                      "flex size-9 flex-none items-center justify-center rounded-[12px]",
                      kindTiles[kindOf(e)],
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.8} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-[13.5px]">
                    <b className="block">{title(e)}</b>
                    <span className="text-[12.5px] text-text-label">
                      {formatDate(e.createdAt, locale, { day: "numeric", month: "short" })} ·{" "}
                      {ref(e)}
                    </span>
                  </span>
                  <span className="flex flex-col items-end text-sm">
                    {amount(e)}
                    <Price cents={e.balanceAfterCents} className="text-xs text-text-label" />
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Deposit() {
  const t = useTranslations("Wallet");
  const locale = useLocale() as Locale;
  const [amount, setAmount] = useState("50");
  const [paying, setPaying] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const cents = dollarsToCents(amount);
  useReturnedDeposit(setMessage);

  function next() {
    if (cents === null) return setMessage({ ok: false, text: t("enterAmount") });
    if (cents < MIN) return setMessage({ ok: false, text: t("min") });
    if (cents > MAX) return setMessage({ ok: false, text: t("max") });
    setMessage(null);
    setPaying(cents);
  }

  return (
    <section
      id="deposit"
      className={cn(
        card,
        "flex flex-[1_1_300px] scroll-mt-4 flex-col gap-3.5 p-5 max-md:flex-none max-md:gap-3 max-md:p-4",
      )}
    >
      <h2 className="text-lg font-extrabold max-md:text-base">
        <span className="max-md:hidden">{t("addMoney")}</span>
        <span className="md:hidden">{t("topUp")}</span>
      </h2>
      <div
        role="radiogroup"
        aria-label={t("quick")}
        className="grid grid-cols-4 gap-1.5 max-md:gap-2"
      >
        {QUICK.map((q) => {
          const on = cents === q;
          return (
            <button
              key={q}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={paying !== null}
              onClick={() => {
                setAmount(String(q / 100));
                setMessage(null);
              }}
              className={cn(
                "h-10 cursor-pointer rounded-[10px] border text-[13.5px] transition-colors duration-(--duration-fast) disabled:cursor-default max-md:h-9 max-md:rounded-full",
                on
                  ? "border-brand bg-brand-tint font-bold text-brand-deep max-md:border-ink max-md:bg-ink max-md:text-surface"
                  : "border-line-control bg-surface font-semibold text-text-body",
              )}
            >
              {formatPrice(q, locale)}
            </button>
          );
        })}
      </div>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-text-body">
        {t("amount")}
        <span className="flex h-11.5 items-center gap-1.5 rounded-md border border-line-control bg-surface px-3.5 focus-within:border-ink max-md:h-13 max-md:rounded-[14px]">
          <b className="text-base text-text-label">$</b>
          <input
            inputMode="decimal"
            dir="ltr"
            value={amount}
            disabled={paying !== null}
            onChange={(e) => {
              setAmount(e.target.value);
              setMessage(null);
            }}
            placeholder="0.00"
            className="min-w-0 flex-1 bg-transparent text-base font-bold text-ink tabular-nums outline-none rtl:text-end"
          />
        </span>
      </label>
      <span className="-mt-1.5 text-[12.5px] text-text-label">{t("limits")}</span>
      {message && (
        <div
          role="status"
          className={cn(
            "rounded-[10px] px-3 py-2.5 text-[13px] font-semibold",
            message.ok ? "bg-success-tint text-success-text" : "bg-error-tint text-error-text",
          )}
        >
          {message.text}
        </div>
      )}
      <AnimatePresence initial={false} mode="wait">
        {paying === null ? (
          <motion.div
            key="next"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Button size="48" onClick={next} className="w-full max-md:h-13 max-md:rounded-[16px]">
              {t("continue")}
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="pay"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <DepositPay
              cents={paying}
              onCancel={() => setPaying(null)}
              onFail={(text) => setMessage({ ok: false, text })}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center gap-2 border-t border-line-divider pt-3 text-xs text-text-label max-md:hidden">
        <LockKeyhole className="size-3.5" strokeWidth={1.8} aria-hidden />
        {t("gatewayNote")}
      </div>
    </section>
  );
}

/**
 * Back from MockGateway with `?payment_intent=`: confirm the deposit once (the server credits
 * the wallet), say how it went, and drop the id from the address.
 */
function useReturnedDeposit(say: (message: { ok: boolean; text: string }) => void) {
  const t = useTranslations("Wallet");
  const locale = useLocale() as Locale;
  const pi = useSearchParams().get("payment_intent");
  const router = useRouter();
  const queryClient = useQueryClient();
  const done = useRef<string | null>(null);

  useEffect(() => {
    if (!pi || done.current === pi) return;
    done.current = pi;
    void api
      .POST("/api/payments/confirm", { body: { paymentIntentId: pi } })
      .catch(() => ({ data: undefined }))
      .then(({ data }) => {
        router.replace("/account/wallet", { scroll: false });
        // Not "failed": the payment may well have gone through, and the webhook will credit it
        if (!data) return say({ ok: false, text: t("checkFailed") });
        const price = formatPrice(data.amountCents, locale);
        if (data.status === "failed") say({ ok: false, text: t("failed") });
        else
          say({
            ok: true,
            text: t(data.status === "succeeded" ? "added" : "addedSoon", { price }),
          });
        void queryClient.invalidateQueries({ queryKey: ["wallet"] });
      });
  }, [pi, router, queryClient, say, t, locale]);
}

/** The amount is set: Pay sends the buyer to MockGateway, which brings them back here. */
function DepositPay({
  cents,
  onCancel,
  onFail,
}: {
  cents: number;
  onCancel: () => void;
  onFail: (text: string) => void;
}) {
  const t = useTranslations("Wallet");
  const tc = useTranslations("CheckoutPage");
  const locale = useLocale() as Locale;
  const [busy, setBusy] = useState(false);
  const price = formatPrice(cents, locale);

  async function submit() {
    if (busy) return;
    setBusy(true);
    const { data } = await api.POST("/api/wallet/deposits", { body: { amountCents: cents } });
    // Busy until MockGateway's page opens
    if (data) return window.location.assign(data.paymentUrl);
    setBusy(false);
    onFail(t("failed"));
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-start gap-2.5 rounded-md bg-page px-3.5 py-3 text-[13px] text-text-body">
        <CreditCard className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
        <span>{tc("cardMobile")}</span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="white"
          size="48"
          onClick={onCancel}
          disabled={busy}
          className="max-md:h-13 max-md:rounded-[16px] max-md:bg-soft"
        >
          {t("back")}
        </Button>
        <Button
          size="48"
          onClick={submit}
          aria-busy={busy}
          className="aria-busy:opacity-70 max-md:h-13 max-md:rounded-[16px]"
        >
          <CreditCard className="size-4.5" strokeWidth={1.8} aria-hidden />
          {t("pay", { price })}
        </Button>
      </div>
    </div>
  );
}
