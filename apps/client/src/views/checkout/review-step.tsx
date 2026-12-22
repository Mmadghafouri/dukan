"use client";

import { MapPin, Tag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { addressLine } from "@/modules/addresses/use-addresses";
import { LineImage, useConditionLabel } from "@/modules/cart/line-parts";
import { type Quote, useChosenAddress } from "@/modules/checkout/use-checkout";
import { buttonVariants } from "@/ui/button";
import { storeInitials } from "@/views/store/store-card";
import {
  barButton,
  card,
  CheckoutHead,
  Columns,
  MobileBar,
  NextArrow,
  pageClass,
  row,
  Summary,
  TrustCard,
  WithQuote,
} from "./parts";

const lnk =
  "flex h-11 items-center text-[13.5px] font-bold text-text-support hover:text-brand md:h-auto md:text-brand md:hover:text-brand-deep";

/** Step 3 (A v2 · Review, M-Review): where it goes and the packages, one per seller. */
export function ReviewStep() {
  const t = useTranslations("CheckoutPage");
  const tl = useTranslations("Addresses");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { address, isPending } = useChosenAddress();
  const n = (v: number) => formatNumber(v, locale);

  // No address yet: back to the step that picks one
  useEffect(() => {
    if (!isPending && !address) router.replace("/checkout/address");
  }, [isPending, address, router]);

  const count = (q: Quote) =>
    q.packages.reduce((s, p) => s + p.items.reduce((a, i) => a + i.quantity, 0), 0);

  return (
    <main className={pageClass}>
      <WithQuote>
        {(quote) => (
          <>
            <CheckoutHead
              step="review"
              title={t("reviewTitle")}
              sub={t("reviewSub", {
                count: count(quote),
                n: n(count(quote)),
                packages: quote.packages.length,
                p: n(quote.packages.length),
              })}
            />
            <Columns
              aside={
                <>
                  <Summary
                    quote={quote}
                    action={
                      <Link
                        href="/checkout/payment"
                        className={buttonVariants({ size: "52", className: "text-[15px]" })}
                      >
                        {t("continuePayment")}
                      </Link>
                    }
                    note={t("codeNext")}
                  />
                  <TrustCard />
                </>
              }
            >
              {address && (
                <section
                  aria-label={t("deliverTo")}
                  className={cn(
                    card,
                    "flex flex-col gap-3 md:flex-row md:items-center md:gap-3.5 md:py-4",
                  )}
                >
                  <div className={cn(row, "md:hidden")}>
                    <h2 className="text-base font-extrabold">{t("deliverTo")}</h2>
                    <Link href="/checkout/address" className={lnk}>
                      {t("change")}
                    </Link>
                  </div>
                  <div className="flex min-w-0 flex-1 items-start gap-3 md:items-center">
                    <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-brand-tint text-brand md:size-9 md:bg-soft md:text-ink">
                      <MapPin className="size-4.5" strokeWidth={1.8} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 text-[13.5px] leading-4.75">
                      <b className="block text-[14.5px]">
                        <span className="md:hidden">{tl(`labels.${address.label}`)}</span>
                        <span className="max-md:hidden">
                          {tl("deliverTo", { label: tl(`labels.${address.label}`) })}
                        </span>
                      </b>
                      <span className="text-text-body">{addressLine(address)}</span>
                      <span className="block text-[12.5px] text-text-label md:inline">
                        <span className="max-md:hidden"> · </span>
                        {address.fullName}
                      </span>
                    </span>
                  </div>
                  <Link href="/checkout/address" className={cn(lnk, "max-md:hidden")}>
                    {t("change")}
                  </Link>
                </section>
              )}
              <div className="flex flex-col gap-4 max-md:hidden">
                {quote.packages.map((pkg, i) => (
                  <PackageCard key={pkg.store.slug} pkg={pkg} number={i + 1} />
                ))}
              </div>
              <MobilePackages quote={quote} />
              <div className="md:hidden">
                <Summary
                  quote={quote}
                  mobileTitle
                  note={
                    <span className="flex items-center gap-2">
                      <Tag className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
                      {t("codeNext")}
                    </span>
                  }
                />
              </div>
            </Columns>
            <MobileBar
              label={t("totalItems", { count: count(quote), n: n(count(quote)) })}
              cents={quote.totalCents}
            >
              <Link href="/checkout/payment" className={barButton}>
                {t("continue")}
                <NextArrow />
              </Link>
            </MobileBar>
          </>
        )}
      </WithQuote>
    </main>
  );
}

export function useShips() {
  const t = useTranslations("Cart");
  const tp = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  return (pkg: Quote["packages"][number]) => {
    const days = Math.max(...pkg.items.map((i) => i.handlingDays));
    return days === 0
      ? t("shipsToday")
      : tp("ships", { count: days, n: formatNumber(days, locale) });
  };
}

function PackageCard({ pkg, number }: { pkg: Quote["packages"][number]; number: number }) {
  const t = useTranslations("Cart");
  const tc = useTranslations("CheckoutPage");
  const locale = useLocale() as Locale;
  const condition = useConditionLabel();
  const ships = useShips();
  return (
    <section
      aria-label={t("packageFrom", { seller: pkg.store.name })}
      className="rounded-[16px] border border-line-card bg-surface"
    >
      <div className="flex items-center gap-3 border-b border-line-divider px-5 py-4">
        <span
          aria-hidden
          className="flex size-9.5 flex-none items-center justify-center overflow-hidden rounded-sm bg-ink text-[13px] font-extrabold text-surface"
        >
          {pkg.store.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
            <img src={pkg.store.logo} alt="" className="size-full object-cover" />
          ) : (
            storeInitials(pkg.store.name)
          )}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14.5px]">
            <bdi>{pkg.store.name}</bdi>
          </b>
          <span className="text-[12.5px] text-text-label">
            {t("package", { n: formatNumber(number, locale) })} · {ships(pkg)}
          </span>
        </span>
      </div>
      {pkg.items.map((line) => (
        <div
          key={line.offerId}
          className="flex items-center gap-4 border-b border-line-divider px-5 py-4"
        >
          <LineImage line={line} className="size-16" />
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-semibold">{line.title}</p>
            <p className="text-[12.5px] text-text-label">
              {condition(line)} · {tc("qty", { n: formatNumber(line.quantity, locale) })}
            </p>
          </div>
          <Price cents={line.priceCents * line.quantity} className="text-base font-bold" />
        </div>
      ))}
      <div className="flex flex-wrap justify-end gap-x-7 gap-y-1 px-5 py-3.5 text-[13.5px] text-text-support">
        <span>
          {t("shipping")}{" "}
          {pkg.shippingCents ? (
            <Price cents={pkg.shippingCents} className="font-bold text-ink" />
          ) : (
            <b className="text-ink">{t("free")}</b>
          )}
        </span>
        <span>
          {t("packageSubtotal")}{" "}
          <Price
            cents={pkg.itemsTotalCents + pkg.shippingCents}
            className="text-[15px] font-bold text-ink"
          />
        </span>
      </div>
    </section>
  );
}

function MobilePackages({ quote }: { quote: Quote }) {
  const t = useTranslations("CheckoutPage");
  const cart = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const ships = useShips();
  const count = quote.packages.length;
  return (
    <section aria-label={t("packagesLabel")} className={cn(card, "flex flex-col gap-3 md:hidden")}>
      <div className={row}>
        <h2 className="text-base font-extrabold">
          {t("packages", { count, n: formatNumber(count, locale) })}
        </h2>
        <Link href="/cart" className={lnk}>
          {t("editCart")}
        </Link>
      </div>
      {quote.packages.flatMap((pkg) =>
        pkg.items.map((line, i) => (
          <div key={line.offerId} className="flex items-center gap-3">
            <LineImage line={line} className="size-14 rounded-[14px]" />
            <span className="min-w-0 flex-1 text-[13.5px] leading-4.5">
              <b className="block truncate">{line.title}</b>
              <span className="text-[12.5px] text-text-label">
                <bdi>{pkg.store.name}</bdi> · {ships(pkg)}
              </span>
            </span>
            <span className="flex flex-col items-end text-[13.5px]">
              <Price cents={line.priceCents * line.quantity} className="font-bold" />
              {/* The package's shipping shows once, on its first line */}
              {i === 0 && (
                <span className="text-xs text-text-label">
                  {pkg.shippingCents ? <Price cents={pkg.shippingCents} /> : cart("free")}
                </span>
              )}
            </span>
          </div>
        )),
      )}
    </section>
  );
}
