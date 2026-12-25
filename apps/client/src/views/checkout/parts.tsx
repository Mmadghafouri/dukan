"use client";

import { ArrowRight, CloudOff, LockKeyhole, RotateCcw, ShoppingBag, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Crumbs } from "@/components/crumbs";
import { Price } from "@/components/price";
import { formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useCart } from "@/modules/cart/use-cart";
import { type Quote, QuoteError, useQuote } from "@/modules/checkout/use-checkout";
import { Button, buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { listPage } from "@/views/product-list/product-list-view";
import { CheckoutSteps } from "@/widgets/checkout-steps/checkout-steps";

// Borderless 24 px cards on mobile, bordered 16 px cards on desktop, as on the cart
export const card =
  "rounded-3xl bg-surface p-4 md:rounded-[16px] md:border md:border-line-card md:p-5";
export const row = "flex items-center justify-between gap-3";
export const pageClass = cn(listPage, "max-md:pb-24 md:gap-5");

type Step = "address" | "review" | "payment";
const stepNumber = { address: 2, review: 3, payment: 4 };

/** Crumbs, the title with its line, and the steps (A v2 · Address to Payment, M-Address to M-Payment). */
export function CheckoutHead({ step, title, sub }: { step: Step; title: string; sub?: string }) {
  const t = useTranslations("CheckoutPage");
  const cart = useTranslations("Cart");
  const locale = useLocale() as Locale;
  return (
    <>
      <Crumbs page={title} path={[{ href: "/cart", name: cart("title") }]} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3.5">
        <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 md:block">
          <h1 className="text-[22px] leading-7 font-extrabold tracking-[-0.02em] md:text-[30px] md:leading-9 rtl:tracking-normal">
            {title}
          </h1>
          <p className="text-[12.5px] text-text-label tabular-nums md:mt-1.5 md:text-sm">
            <span className="md:hidden">
              {t("stepOf", {
                n: formatNumber(stepNumber[step], locale),
                of: formatNumber(4, locale),
              })}
            </span>
            {sub && <span className="max-md:hidden">{sub}</span>}
          </p>
        </div>
        <div className="max-md:w-full">
          <CheckoutSteps current={step} />
        </div>
      </div>
    </>
  );
}

/** Two columns on desktop: the step's content and the summary aside. */
export function Columns({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-3 md:gap-4">{children}</div>
      <aside className="flex flex-col gap-3 max-md:hidden md:sticky md:top-(--sticky-top) md:w-80 md:flex-none">
        {aside}
      </aside>
    </div>
  );
}

/** Items, shipping, then whatever the step adds (discount, wallet, card), the total and an action. */
export function Summary({
  quote,
  extra,
  action,
  note,
  mobileTitle,
  className,
}: {
  quote: Quote;
  extra?: React.ReactNode;
  action?: React.ReactNode;
  note?: React.ReactNode;
  mobileTitle?: boolean;
  className?: string;
}) {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const count = quote.packages.reduce(
    (sum, p) => sum + p.items.reduce((s, i) => s + i.quantity, 0),
    0,
  );
  const packages = quote.packages.length;
  return (
    <div className={cn(card, "flex flex-col gap-3 text-[13.5px] text-text-support", className)}>
      <h2 className="text-base font-extrabold text-ink md:font-bold">
        {mobileTitle ? (
          <>
            <span className="md:hidden">{t("summaryTitle")}</span>
            <span className="max-md:hidden">{t("orderSummary")}</span>
          </>
        ) : (
          t("orderSummary")
        )}
      </h2>
      <div className={row}>
        <span>{t("itemsCount", { n: n(count) })}</span>
        <Price cents={quote.itemsTotalCents} className="font-bold text-ink" />
      </div>
      <div className={row}>
        <span>{t("shippingCount", { count: packages, n: n(packages) })}</span>
        {quote.shippingCents ? (
          <Price cents={quote.shippingCents} className="font-bold text-ink" />
        ) : (
          <b className="text-ink">{t("free")}</b>
        )}
      </div>
      {extra}
      <div className={cn(row, "items-baseline border-t border-line-divider pt-3")}>
        <b className="text-ink">{t("total")}</b>
        <Price
          cents={quote.totalCents}
          className="text-[22px] font-extrabold tracking-[-0.02em] text-ink md:text-[28px]"
        />
      </div>
      {action}
      {note && <span className="text-[12.5px] text-text-label md:text-xs">{note}</span>}
    </div>
  );
}

export function TrustCard() {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const { data: cart } = useCart();
  return (
    <div className={cn(card, "flex flex-col gap-2.5 text-[13px] text-text-body md:px-5 md:py-4")}>
      <span className="flex items-center gap-2.5">
        <Truck className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
        {cart && t("freeFrom", { price: formatPrice(cart.freeShippingFromCents, locale) })}
      </span>
      <span className="flex items-center gap-2.5">
        <RotateCcw className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
        {t("returns")}
      </span>
      <span className="flex items-center gap-2.5">
        <LockKeyhole className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
        {t("secure")}
      </span>
    </div>
  );
}

/** Mobile: the white bar above the dock with a figure and the step's main button. */
export function MobileBar({
  label,
  cents,
  children,
}: {
  label: React.ReactNode;
  cents: number;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-x-4 bottom-24.5 z-30 flex items-center gap-3 rounded-3xl bg-surface py-2 ps-4 pe-2 shadow-float md:hidden">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] text-text-label">{label}</span>
        <Price cents={cents} className="text-lg leading-5.5 font-extrabold" />
      </span>
      {children}
    </div>
  );
}

export const barButton = buttonVariants({ size: "52", className: "min-w-41 rounded-[16px]" });

export function NextArrow() {
  return <ArrowRight className="size-4.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />;
}

/**
 * Loads the quote and shows the step only once it is there: skeletons while loading, the empty
 * cart if nothing can be bought, a retry box if it failed.
 */
export function WithQuote({ children }: { children: (quote: Quote) => React.ReactNode }) {
  const t = useTranslations("CheckoutPage");
  const cart = useTranslations("Cart");
  const { data: quote, error, isPending, refetch } = useQuote();
  if (quote) return children(quote);
  if (isPending) {
    return (
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-3 md:gap-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-44 rounded-3xl md:rounded-[16px]" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-3xl md:w-80 md:flex-none md:rounded-[16px]" />
      </div>
    );
  }
  if (error instanceof QuoteError && error.code === "cart_empty") {
    return (
      <EmptyState
        icon={<ShoppingBag strokeWidth={1.8} aria-hidden />}
        title={cart("empty")}
        text={t("emptyText")}
        action={
          <Link href="/cart" className={buttonVariants({ className: "w-full md:w-auto" })}>
            {t("backToCart")}
          </Link>
        }
        className="py-8 md:py-12"
      />
    );
  }
  return (
    <EmptyState
      icon={<CloudOff strokeWidth={1.8} aria-hidden />}
      title={t("loadFailed")}
      text={cart("loadFailedText")}
      action={
        <Button variant="white" onClick={() => void refetch()} className="w-full md:w-auto">
          {cart("retry")}
        </Button>
      }
      className="py-8 md:py-12"
    />
  );
}
