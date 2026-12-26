"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CircleCheck,
  CircleX,
  Copy,
  CreditCard,
  Mail,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Price } from "@/components/price";
import { formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { LineImage } from "@/modules/cart/line-parts";
import { useCart } from "@/modules/cart/use-cart";
import { chooseAddress } from "@/modules/checkout/use-checkout";
import { useWallet } from "@/modules/wallet/use-wallet";
import { Button, buttonVariants } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import { notify } from "@/ui/toaster";

type Order = components["schemas"]["Order"];

const card = "rounded-3xl bg-surface p-4 md:rounded-[16px] md:border md:border-line-card md:p-6";
const wrap =
  "mx-auto flex w-full max-w-180 flex-1 flex-col gap-3 px-5 pt-2 pb-8 md:gap-5 md:px-8 md:pt-10 md:pb-16";
const pair = "grid grid-cols-1 gap-2.5 md:flex md:justify-center md:gap-3";

/**
 * After Pay (A v2 · Result and Result failed, M-Result, M-Result-Failed). `?order=` came from a
 * wallet-only payment; `?payment_intent=` from MockGateway's page, so the server is asked to
 * confirm the payment first, which places the order.
 */
export function ResultView() {
  const params = useSearchParams();
  const pi = params.get("payment_intent");
  return pi ? <Confirm pi={pi} /> : <Placed number={params.get("order")} />;
}

/** Back from MockGateway: confirm the payment once, then show how it ended. */
function Confirm({ pi }: { pi: string }) {
  const t = useTranslations("Result");
  const { data: me } = useMe();
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["confirm", pi],
    queryFn: async () => {
      const { data } = await api.POST("/api/payments/confirm", {
        body: { paymentIntentId: pi },
      });
      if (!data) throw new Error("The payment could not be checked");
      return data;
    },
    enabled: !!me,
    staleTime: Infinity,
    retry: 1,
  });
  if (isError) return <CheckFailed busy={isFetching} onRetry={() => void refetch()} />;
  if (isPending) return <Placing checking />;
  if (data.status === "failed") return <Failed />;
  if (data.status === "succeeded" && data.orderNumber) {
    return <Placed number={data.orderNumber} />;
  }
  return <Paid text={data.status === "refunded" ? t("refunded") : t("paidSlow")} />;
}

/** Our server couldn't reach MockGateway (or answered an error): say so, and let them retry. */
function CheckFailed({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
  const t = useTranslations("Result");
  return (
    <main className={wrap}>
      <div role="alert" className={cn(card, "flex flex-col items-center gap-3 py-10 text-center")}>
        <RefreshCw className="size-10 text-text-label" strokeWidth={1.8} aria-hidden />
        <h1 className="text-2xl font-extrabold">{t("checkTitle")}</h1>
        <p className="max-w-120 text-sm text-text-support">{t("checkText")}</p>
        <Button
          size="48"
          onClick={onRetry}
          aria-busy={busy}
          className="mt-2 min-w-44 aria-busy:opacity-70"
        >
          {t("tryAgain")}
        </Button>
      </div>
    </main>
  );
}

function Placed({ number }: { number: string | null }) {
  const t = useTranslations("Result");
  const { data: me } = useMe();
  const { data: order, isPending } = useQuery({
    queryKey: ["placed", number],
    queryFn: async () => {
      const { data } = await api.GET("/api/orders/{number}", {
        params: { path: { number: number! } },
      });
      return data ?? null;
    },
    enabled: !!me && !!number,
    staleTime: Infinity,
  });

  // The order is in: the cart and the wallet changed, and the next checkout starts from the
  // default address
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!order) return;
    chooseAddress(null);
    void queryClient.invalidateQueries({ queryKey: ["cart"] });
    void queryClient.invalidateQueries({ queryKey: ["wallet"] });
  }, [order, queryClient]);

  if (isPending && number) return <Placing />;
  if (!order) return <Paid text={t("paidSlow")} />;
  return <Success order={order} />;
}

/** The spinner; `checking` while MockGateway is asked, before anything is known to be paid. */
function Placing({ checking = false }: { checking?: boolean }) {
  const t = useTranslations("Result");
  return (
    <main className={wrap}>
      <div className={cn(card, "flex flex-col items-center gap-3 py-10 text-center")}>
        <RefreshCw
          className="size-8 animate-spin text-text-label motion-reduce:animate-none"
          strokeWidth={1.8}
          aria-hidden
        />
        <b className="text-lg">{checking ? t("checking") : t("placing")}</b>
        {!checking && <span className="text-[13.5px] text-text-label">{t("placingText")}</span>}
      </div>
      <Skeleton className="h-56 rounded-3xl md:rounded-[16px]" />
    </main>
  );
}

/** Paid, but there is no order to show (still going through, or the money went to the wallet). */
function Paid({ text }: { text: string }) {
  const t = useTranslations("Result");
  return (
    <main className={wrap}>
      <div className={cn(card, "flex flex-col items-center gap-3 py-10 text-center")}>
        <CircleCheck className="size-10 text-success-text" strokeWidth={1.8} aria-hidden />
        <h1 className="text-2xl font-extrabold">{t("paidTitle")}</h1>
        <p className="text-sm text-text-support">{text}</p>
        <Link href="/" className={buttonVariants({ className: "mt-2" })}>
          {t("keepShopping")}
        </Link>
      </div>
    </main>
  );
}

const STEPS = ["paid", "checking", "sending", "delivered"] as const;
const perf = "mx-5 border-t-2 border-dashed border-line-card";
// Option A · Receipt (owner's pick, 26 Dec): the dots of the burst around the tick
const BURST = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const r = 60 + (i % 3) * 18;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, colour: i % 4 };
});
const BURST_COLOURS = ["bg-brand", "bg-live", "bg-amber", "bg-navy"];

function Success({ order }: { order: Order }) {
  const t = useTranslations("Result");
  const status = useTranslations("Orders.status");
  const locale = useLocale() as Locale;
  const still = useReducedMotion();
  const { data: me } = useMe();
  const { data: wallet } = useWallet();
  const count = order.packages.length;
  const n = (v: number) => formatNumber(v, locale);
  const rise = (i: number) =>
    still
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: 0.15 + i * 0.05, duration: 0.4, ease: "easeOut" as const },
        };
  const share = (c: number) => `${(c / order.totalCents) * 100}%`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(order.number);
      notify.success(t("copied"));
    } catch {
      notify.error(t("notCopied"));
    }
  }

  return (
    <main className={wrap}>
      <div className="overflow-hidden rounded-[26px] bg-surface md:rounded-[22px] md:border md:border-line-card">
        <section className="relative flex flex-col items-center overflow-hidden px-5 pt-7 pb-6 text-center md:px-7 md:pt-10 md:pb-8">
          {!still &&
            BURST.map((d, i) => (
              <motion.span
                key={i}
                aria-hidden
                className={cn(
                  "absolute top-16 left-1/2 size-1.75 rounded-[2px] md:top-19",
                  BURST_COLOURS[d.colour],
                )}
                initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                animate={{ x: d.x, y: d.y, rotate: 200, opacity: 0 }}
                transition={{ delay: 0.2, duration: 0.9, ease: "easeOut" }}
              />
            ))}
          <motion.span
            className="mb-4 flex size-19 items-center justify-center rounded-full bg-success-tint text-success-text"
            initial={still ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 16 }}
          >
            <Check className="size-8.5" strokeWidth={2.6} aria-hidden />
          </motion.span>
          <motion.h1
            {...rise(0)}
            className="text-[28px] leading-tight font-extrabold tracking-[-0.03em] md:text-[34px]"
          >
            {t("success")}
          </motion.h1>
          <motion.p
            {...rise(1)}
            className="mt-2.5 max-w-110 text-sm text-text-support md:text-[15px]"
          >
            {me ? t("thanks", { name: me.name.split(" ")[0] }) : t("placedPlain")}
          </motion.p>
          <motion.div
            {...rise(2)}
            className="mt-6 text-[38px] leading-none font-extrabold tracking-[-0.03em] md:text-[44px]"
          >
            <Price cents={order.totalCents} from={0} />
          </motion.div>
          <motion.div {...rise(3)} className="mt-4 flex flex-wrap justify-center gap-2">
            <span className="flex items-center rounded-full bg-success-tint px-2.5 text-xs font-bold text-success-text">
              {t("paid")}
            </span>
            <button
              type="button"
              onClick={() => void copy()}
              aria-label={t("copyOrder", { number: order.number })}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] bg-soft px-2.5 text-[13px] font-bold hover:bg-line-control"
            >
              <Copy className="size-3.5" strokeWidth={2} aria-hidden />
              <bdi dir="ltr">{order.number}</bdi>
            </button>
          </motion.div>
        </section>

        <div className={perf} />
        <section aria-labelledby="how-paid" className="p-4.5 md:px-7 md:py-5.5">
          <div className="mb-3.5 flex items-baseline justify-between gap-3">
            <h2 id="how-paid" className="text-lg font-extrabold">
              {t("howPaid")}
            </h2>
            {wallet && (
              <span className="text-[12.5px] text-text-label">
                {t("walletNow", { price: formatPrice(wallet.availableCents, locale) })}
              </span>
            )}
          </div>
          <div className="flex h-2.5 gap-0.75" aria-hidden>
            {order.walletCents > 0 && (
              <motion.i
                className="block rounded-full bg-swatch-blue"
                initial={still ? false : { width: 0 }}
                animate={{ width: share(order.walletCents) }}
                transition={{ delay: 0.45, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
              />
            )}
            {order.cardCents > 0 && (
              <motion.i
                className="block rounded-full bg-ink"
                initial={still ? false : { width: 0 }}
                animate={{ width: share(order.cardCents) }}
                transition={{ delay: 0.45, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
              />
            )}
          </div>
          <div className="mt-3.5 grid gap-2.5 text-sm text-text-support">
            {order.walletCents > 0 && (
              <div className="flex items-center justify-between gap-2.5">
                <span className="flex items-center gap-2.5">
                  <span className="size-2.5 flex-none rounded-[3px] bg-swatch-blue" />
                  {t("fromWallet")}
                </span>
                <Price cents={order.walletCents} className="font-bold text-ink" />
              </div>
            )}
            {order.cardCents > 0 && (
              <div className="flex items-center justify-between gap-2.5">
                <span className="flex items-center gap-2.5">
                  <span className="size-2.5 flex-none rounded-[3px] bg-ink" />
                  {t("byCard")}
                </span>
                <Price cents={order.cardCents} className="font-bold text-ink" />
              </div>
            )}
          </div>
        </section>

        <div className={perf} />
        <section aria-labelledby="your-packages" className="p-4.5 md:px-7 md:py-5.5">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <h2 id="your-packages" className="text-lg font-extrabold">
              {t("onTheWay", { count, n: n(count) })}
            </h2>
            <span className="text-[12.5px] text-text-label max-md:hidden">{t("shipsOwn")}</span>
          </div>
          {order.packages.map((pkg, i) => {
            const first = pkg.items[0];
            const at = Math.max(0, STEPS.indexOf(pkg.status as (typeof STEPS)[number]));
            return (
              <motion.div
                key={pkg.id}
                {...rise(6 + i * 1.6)}
                className="grid grid-cols-[56px_1fr_auto] items-center gap-x-3.5 gap-y-1.5 border-t border-line-divider py-4 first-of-type:border-t-0 md:grid-cols-[64px_1fr_auto]"
              >
                <LineImage
                  line={first ?? {}}
                  className="row-span-2 size-14 rounded-[14px] md:size-16 md:rounded-2xl"
                />
                <b className="truncate text-[14.5px]">{pkg.items.map((l) => l.title).join(", ")}</b>
                <Price cents={pkg.totalCents} className="text-end text-[14.5px] font-extrabold" />
                <span className="col-span-2 text-[12.5px] text-text-label">
                  <bdi>{pkg.store.name}</bdi> · {t("packageOf", { n: n(i + 1), count: n(count) })}
                </span>
                <span className="col-span-2 col-start-2 mt-1.5 grid grid-cols-4 gap-1" aria-hidden>
                  {STEPS.map((s, j) => (
                    <span
                      key={s}
                      className={cn(
                        "h-1 rounded-full",
                        j <= at ? "bg-success-text" : "bg-line-divider",
                      )}
                    />
                  ))}
                </span>
                <span className="col-span-2 col-start-2 grid grid-cols-4 gap-1 text-[11.5px] text-text-label">
                  {STEPS.map((s, j) => (
                    <span
                      key={s}
                      className={cn(j === at ? "font-bold text-success-text" : "max-md:invisible")}
                    >
                      {status(s)}
                    </span>
                  ))}
                </span>
              </motion.div>
            );
          })}
        </section>
      </div>

      {me?.email && (
        <motion.p
          {...rise(12)}
          className="flex items-start gap-3 rounded-2xl bg-hero px-4.5 py-4 text-[13.5px] text-text-body"
        >
          <Mail className="mt-0.5 size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
          <span>
            {t.rich("emailedNotice", {
              email: () => (
                <bdi dir="ltr" className="font-bold break-all text-ink">
                  {me.email}
                </bdi>
              ),
            })}
          </span>
        </motion.p>
      )}

      <div className="grid grid-cols-2 gap-2.5 max-md:sticky max-md:bottom-24.5 max-md:z-20 max-md:bg-linear-to-b max-md:from-transparent max-md:to-page max-md:to-30% max-md:pt-4.5 md:gap-3">
        <Link
          href={`/account/orders/${order.number}`}
          className={buttonVariants({ size: "48", className: "max-md:h-13 max-md:rounded-[16px]" })}
        >
          {t("track")}
        </Link>
        <Link
          href="/"
          className={buttonVariants({
            variant: "white",
            size: "48",
            className: "max-md:h-13 max-md:rounded-[16px] max-md:bg-soft",
          })}
        >
          {t("keepShopping")}
        </Link>
      </div>
    </main>
  );
}

function Failed() {
  const t = useTranslations("Result");
  const locale = useLocale() as Locale;
  const { data: wallet } = useWallet();
  const { data: cart } = useCart();
  const lines =
    cart?.packages.flatMap((p) => p.items.map((line) => ({ line, store: p.store.name }))) ?? [];
  const count = cart?.count ?? 0;

  return (
    <main className={wrap}>
      <section className={cn(card, "flex flex-col items-center gap-3 text-center md:py-10")}>
        <span className="flex size-16 items-center justify-center rounded-full bg-error-tint text-error-text">
          <CircleX className="size-8" strokeWidth={1.8} aria-hidden />
        </span>
        <h1 className="text-2xl font-extrabold tracking-[-0.02em] md:text-[30px]">
          <span className="md:hidden">{t("failedShort")}</span>
          <span className="max-md:hidden">{t("failed")}</span>
        </h1>
        <p className="max-w-120 text-sm text-text-support md:text-[15px]">
          {wallet
            ? t.rich("failedText", {
                balance: () => (
                  <b className="text-ink">
                    <Price cents={wallet.availableCents} />
                  </b>
                ),
              })
            : t("failedPlain")}
        </p>
        <div className={cn(pair, "w-full max-md:hidden")}>
          <Link
            href="/checkout/payment"
            className={buttonVariants({ size: "48", className: "min-w-44" })}
          >
            {t("tryAgain")}
          </Link>
          <Link
            href="/cart"
            className={buttonVariants({ variant: "white", size: "48", className: "min-w-44" })}
          >
            {t("backToCart")}
          </Link>
        </div>
      </section>

      <section
        aria-label={t("whatNow")}
        className={cn(card, "flex flex-col gap-3 text-[13.5px] text-text-body")}
      >
        <h2 className="text-base font-extrabold text-ink">{t("whatNow")}</h2>
        <p className="flex items-start gap-3">
          <CreditCard className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
          <span>{t("retryCard")}</span>
        </p>
        <p className="flex items-start gap-3">
          <ShoppingBag className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
          <span>{t("stillHeld", { count, n: formatNumber(count, locale) })}</span>
        </p>
      </section>

      {cart && lines.length > 0 && (
        <section aria-label={t("stillInCart")} className={cn(card, "flex flex-col gap-3")}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-extrabold">{t("stillInCart")}</h2>
            <Price cents={cart.totalCents} className="font-bold" />
          </div>
          {lines.map(({ line, store }) => (
            <div key={line.offerId} className="flex items-center gap-3">
              <LineImage line={line} className="size-14 rounded-[14px]" />
              <span className="min-w-0 flex-1 text-[13.5px]">
                <b className="block truncate">{line.title}</b>
                <span className="text-[12.5px] text-text-label">
                  <bdi>{store}</bdi>
                </span>
              </span>
            </div>
          ))}
        </section>
      )}

      <div className={cn(pair, "md:hidden")}>
        <Link
          href="/checkout/payment"
          className={buttonVariants({ size: "52", className: "rounded-[16px]" })}
        >
          {t("tryAgain")}
        </Link>
        <Link
          href="/cart"
          className={buttonVariants({ variant: "soft", size: "52", className: "rounded-[16px]" })}
        >
          {t("backToCart")}
        </Link>
      </div>
    </main>
  );
}
