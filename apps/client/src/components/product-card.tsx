import { Heart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, ViewTransition } from "react";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { setOpenedCard } from "@/modules/catalog/opened-card";
import { Skeleton } from "@/ui/skeleton";
import { Price } from "./price";
import { Rating } from "./rating";

const card =
  "flex min-w-0 flex-col gap-2 rounded-lg border border-line-card bg-surface p-3 max-md:rounded-[20px] max-md:border-0 max-md:p-1.5";
const details = "flex flex-col gap-2 max-md:gap-1 max-md:px-1.5 max-md:pb-1.5";

// Grade labels on a used deal's picture
const gradeTint = {
  like_new: "bg-success-tint text-success-text",
  good: "bg-navy-tint text-navy-text",
  fair: "bg-peach text-peach-text",
};

/**
 * The "Clean float" product card (A v2 · Home, M-Home): the picture lifts on hover. On Home it is
 * also a flash deal (stock left, red price), a used deal (grade, saving) or a new arrival. On a
 * store's own page (A v2 · Seller storefront) it shows the stock, not the sellers.
 */
export function ProductCard({
  product,
  kind,
  className,
}: {
  product: components["schemas"]["ProductCard"];
  kind?: "deal" | "used" | "arrival" | "store";
  className?: string;
}) {
  const t = useTranslations("Product");
  const locale = useLocale() as Locale;
  // Not the slug: a product can be in two sections of one page
  const transitionName = useId();
  const { offer, sellerCount, usedFromCents, newFromCents } = product;
  const off = offer?.compareAtCents ? offer.priceCents / offer.compareAtCents - 1 : 0;
  const grade = kind === "used" ? offer?.grade : undefined;
  const saving =
    kind === "used" && offer && newFromCents ? Math.max(0, newFromCents - offer.priceCents) : 0;
  const oldCents = saving ? newFromCents : off < 0 ? offer?.compareAtCents : undefined;

  return (
    <article
      className={cn(
        "group relative transition-colors duration-(--duration-fast) hover:border-brand/30 has-[a:focus-visible]:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)]",
        card,
        // On the coloured bands
        (kind === "deal" || kind === "used") && "border-0",
        className,
      )}
    >
      <div
        className={cn(
          "relative aspect-4/5 overflow-hidden rounded-xl bg-page transition-transform duration-200 ease-out group-hover:-translate-y-1 max-md:rounded-lg",
          kind === "deal" && "max-md:aspect-square",
        )}
      >
        {product.image && (
          <ViewTransition name={transitionName} share="morph" default="none">
            {/* eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first */}
            <img src={product.image} alt="" loading="lazy" className="size-full object-cover" />
          </ViewTransition>
        )}
        {grade && (
          <span
            className={cn(
              "absolute start-2.5 top-2.5 rounded-full px-2 py-0.75 text-[11.5px] font-bold",
              gradeTint[grade],
            )}
          >
            {t(`grades.${grade}`)}
          </span>
        )}
        {kind === "arrival" && (
          <span className="absolute start-3 top-3 rounded-[8px] bg-ink px-2 py-1 text-[11.5px] font-extrabold text-surface max-md:start-2 max-md:top-2">
            {t("isNew")}
          </span>
        )}
        {off < 0 && !grade && kind !== "arrival" && (
          // The position is on the outer element: dir="ltr" would turn `start` into left
          <span className="absolute start-3 top-3 rounded-[8px] bg-surface px-2 py-1 text-xs font-extrabold text-brand tabular-nums max-md:start-2 max-md:top-2">
            <bdi dir="ltr">{formatNumber(off, locale, { style: "percent" })}</bdi>
          </span>
        )}
        {/* shortcut: a drawing until favorite lists exist; make it a toggle button in phase 7 */}
        <span
          aria-hidden
          className={cn(
            "absolute end-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-surface text-text-body max-md:end-2 max-md:top-2",
            kind === "deal" && "max-md:hidden",
          )}
        >
          <Heart className="size-4" strokeWidth={1.8} />
        </span>
        {usedFromCents !== undefined && kind !== "used" && (
          <span className="absolute start-2.5 bottom-2.5 rounded-full bg-amber-tint px-2.25 py-1 text-[11.5px] font-bold text-amber-text max-md:start-2 max-md:bottom-2">
            {t.rich("usedFrom", { price: () => <Price cents={usedFromCents} /> })}
          </span>
        )}
      </div>
      <div className={details}>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-text-label max-md:text-[11px]">
          <span
            className={cn(
              "truncate font-bold tracking-[.06em] uppercase",
              kind === "used" && "text-amber-text",
            )}
          >
            {kind === "used" ? t("usedBrand", { brand: product.brand }) : product.brand}
          </span>
          {kind === "deal" && offer ? (
            <span className="flex-none font-bold text-brand-deep">
              {t("left", { n: formatNumber(offer.stock, locale) })}
            </span>
          ) : saving > 0 ? (
            <span className="flex-none font-bold text-success-text">
              {t.rich("save", { price: () => <Price cents={saving} /> })}
            </span>
          ) : (
            <Rating value={product.rating} />
          )}
        </div>
        <Link
          href={`/p/${product.slug}${kind === "used" ? "?condition=used" : ""}`}
          onNavigate={() =>
            setOpenedCard(
              product.image
                ? { slug: product.slug, image: product.image, transitionName }
                : undefined,
            )
          }
          className="line-clamp-2 min-h-[2lh] text-[13.5px] leading-[1.4] text-ink after:absolute after:inset-0 focus-visible:shadow-none max-md:text-[13px] rtl:leading-normal"
        >
          {product.title}
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {offer && (
            <Price
              cents={offer.priceCents}
              className={cn(
                "text-[19px] font-bold tracking-[-0.01em] text-ink max-md:text-base",
                kind === "deal" && "text-brand",
              )}
            />
          )}
          {oldCents !== undefined && (
            <s className="text-[12.5px] text-text-label max-md:text-[11.5px]">
              {saving ? (
                t.rich("newPrice", { price: () => <Price cents={oldCents} /> })
              ) : (
                <>
                  <span className="sr-only">{t("oldPrice")} </span>
                  <Price cents={oldCents} />
                </>
              )}
            </s>
          )}
          {(!kind || kind === "arrival" || kind === "store") && (
            <span className="text-xs whitespace-nowrap text-text-label max-md:w-full md:ms-auto">
              {!offer?.inStock
                ? t("soldOut")
                : kind === "store"
                  ? t(offer.stock < 5 ? "left" : "inStock", {
                      n: formatNumber(offer.stock, locale),
                    })
                  : t("sellers", { count: sellerCount, n: formatNumber(sellerCount, locale) })}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className={card}>
      <Skeleton className="aspect-4/5 rounded-xl max-md:rounded-lg" />
      <div className={details}>
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-9.5" />
        <Skeleton className="h-7 w-2/3" />
      </div>
    </div>
  );
}
