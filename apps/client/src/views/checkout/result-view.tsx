"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, CreditCard, RefreshCw, ShoppingBag, Wallet } from "lucide-react";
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

function Success({ order }: { order: Order }) {
  const t = useTranslations("Result");
  const locale = useLocale() as Locale;
  const { data: me } = useMe();
  const { data: wallet } = useWallet();
  const price = (c: number) => formatPrice(c, locale);
  const paidWith =
    order.walletCents && order.cardCents
      ? t("paidBoth", { wallet: price(order.walletCents), card: price(order.cardCents) })
      : order.walletCents
        ? t("paidWallet")
        : t("paidCard");
  const count = order.packages.length;

  return (
    <main className={wrap}>
      <section className={cn(card, "flex flex-col items-center gap-3 text-center md:py-10")}>
        <span className="flex size-16 items-center justify-center rounded-full bg-success-tint text-success-text">
          <CircleCheck className="size-8" strokeWidth={1.8} aria-hidden />
        </span>
        <h1 className="text-2xl font-extrabold tracking-[-0.02em] md:text-[30px]">
          <span className="md:hidden">{t("placedShort")}</span>
          <span className="max-md:hidden">{t("success")}</span>
        </h1>
        <p className="max-w-120 text-sm text-text-support md:text-[15px]">
          <span className="max-md:hidden">
            {t.rich("successText", {
              order: () => (
                <b dir="ltr" className="text-ink">
                  {order.number}
                </b>
              ),
              total: () => <b className="text-ink">{price(order.totalCents)}</b>,
              how: paidWith,
            })}
          </span>
          <span className="md:hidden">
            {t.rich("placedText", {
              order: () => (
                <b dir="ltr" className="text-ink">
                  {order.number}
                </b>
              ),
            })}
            {me?.email && (
              <>
                {" "}
                {t.rich("emailed", {
                  email: () => (
                    <bdi dir="ltr" className="break-all">
                      {me.email}
                    </bdi>
                  ),
                })}
              </>
            )}
          </span>
        </p>
        <div className={cn(pair, "w-full max-md:hidden")}>
          <Link href="/" className={buttonVariants({ size: "48", className: "min-w-44" })}>
            {t("keepShopping")}
          </Link>
          <Link
            href={`/account/orders/${order.number}`}
            className={buttonVariants({ variant: "white", size: "48", className: "min-w-44" })}
          >
            {t("viewOrder")}
          </Link>
        </div>
      </section>

      <section
        aria-label={t("paymentLabel")}
        className={cn(card, "flex flex-col gap-3 text-sm text-text-support md:hidden")}
      >
        <h2 className="text-base font-extrabold text-ink">
          {t("youPaid", { price: price(order.totalCents) })}
        </h2>
        {order.walletCents > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Wallet className="size-4" strokeWidth={1.8} aria-hidden />
              {t("fromWallet")}
            </span>
            <Price cents={order.walletCents} className="font-bold text-ink" />
          </div>
        )}
        {order.cardCents > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CreditCard className="size-4" strokeWidth={1.8} aria-hidden />
              {t("byCard")}
            </span>
            <Price cents={order.cardCents} className="font-bold text-ink" />
          </div>
        )}
        {wallet && (
          <span className="text-[12.5px] text-text-label">
            {t("balanceNow", { price: price(wallet.availableCents) })}
          </span>
        )}
      </section>

      <section aria-labelledby="your-packages" className={cn(card, "flex flex-col gap-3")}>
        <h2 id="your-packages" className="text-base font-extrabold md:text-xl">
          <span className="md:hidden">
            {t("packages", { count, n: formatNumber(count, locale) })}
          </span>
          <span className="max-md:hidden">{t("yourPackages")}</span>
        </h2>
        {order.packages.map((pkg, i) => {
          const first = pkg.items[0];
          return (
            <div
              key={pkg.id}
              className="flex items-center gap-3 md:border-t md:border-line-divider md:pt-3"
            >
              {first && <LineImage line={first} className="size-14 rounded-[14px] md:size-16" />}
              <span className="min-w-0 flex-1 text-[13.5px] leading-4.75">
                <b className="block truncate text-sm md:font-semibold">
                  {pkg.items.map((l) => l.title).join(", ")}
                </b>
                <span className="text-[12.5px] text-text-label">
                  <bdi>{pkg.store.name}</bdi> · {t("package", { n: formatNumber(i + 1, locale) })}
                  <span className="max-md:hidden">
                    {" · "}
                    <Price cents={pkg.totalCents} />
                  </span>
                </span>
              </span>
              <span className="rounded-full bg-pill-grey px-2.5 py-1 text-[11.5px] font-bold text-pill-grey-text">
                {t("paid")}
              </span>
            </div>
          );
        })}
        <span className="text-[12.5px] text-text-label">{t("steps")}</span>
      </section>

      <div className={cn(pair, "md:hidden")}>
        <Link
          href={`/account/orders/${order.number}`}
          className={buttonVariants({ size: "52", className: "rounded-[16px]" })}
        >
          {t("track")}
        </Link>
        <Link
          href="/"
          className={buttonVariants({ variant: "soft", size: "52", className: "rounded-[16px]" })}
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
