import { Heart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { Skeleton } from "@/ui/skeleton";
import { Price } from "./price";
import { Rating } from "./rating";

const card =
  "flex min-w-0 flex-col gap-2 rounded-lg border border-line-card bg-surface p-3 max-md:rounded-[20px] max-md:border-0 max-md:p-1.5";
const details = "flex flex-col gap-2 max-md:gap-1 max-md:px-1.5 max-md:pb-1.5";

/** The "Clean float" product card (A v2 · Home, M-Home): the picture lifts on hover. */
export function ProductCard({ product }: { product: components["schemas"]["ProductCard"] }) {
  const t = useTranslations("Product");
  const locale = useLocale() as Locale;
  const { offer, sellerCount, usedFromCents } = product;
  const off = offer?.compareAtCents ? offer.priceCents / offer.compareAtCents - 1 : 0;

  return (
    <article
      className={`group relative transition-colors duration-(--duration-fast) hover:border-brand/30 has-[a:focus-visible]:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)] ${card}`}
    >
      <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-page transition-transform duration-200 ease-out group-hover:-translate-y-1 max-md:rounded-lg">
        {product.image && (
          // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
          <img src={product.image} alt="" loading="lazy" className="size-full object-cover" />
        )}
        {off < 0 && (
          // The position is on the outer element: dir="ltr" would turn `start` into left
          <span className="absolute start-3 top-3 rounded-[8px] bg-surface px-2 py-1 text-xs font-extrabold text-brand tabular-nums max-md:start-2 max-md:top-2">
            <bdi dir="ltr">{formatNumber(off, locale, { style: "percent" })}</bdi>
          </span>
        )}
        {/* shortcut: a drawing until favorite lists exist; make it a toggle button in phase 7 */}
        <span
          aria-hidden
          className="absolute end-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-surface text-text-body max-md:end-2 max-md:top-2"
        >
          <Heart className="size-4" strokeWidth={1.8} />
        </span>
        {usedFromCents !== undefined && (
          <span className="absolute start-2.5 bottom-2.5 rounded-full bg-amber-tint px-2.25 py-1 text-[11.5px] font-bold text-amber-text max-md:start-2 max-md:bottom-2">
            {t.rich("usedFrom", { price: () => <Price cents={usedFromCents} /> })}
          </span>
        )}
      </div>
      <div className={details}>
        <div className="flex items-center justify-between gap-2 text-xs text-text-label max-md:text-[11px]">
          <span className="truncate font-bold tracking-[.06em] uppercase">{product.brand}</span>
          <Rating value={product.rating} />
        </div>
        <Link
          href={`/p/${product.slug}`}
          className="line-clamp-2 min-h-[2lh] text-[13.5px] leading-[1.4] text-ink after:absolute after:inset-0 focus-visible:shadow-none max-md:text-[13px] rtl:leading-normal"
        >
          {product.title}
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          {offer && (
            <Price
              cents={offer.priceCents}
              className="text-[19px] font-bold tracking-[-0.01em] text-ink max-md:text-base"
            />
          )}
          {offer?.compareAtCents !== undefined && off < 0 && (
            <s className="text-[12.5px] text-text-label max-md:text-[11.5px]">
              <span className="sr-only">{t("oldPrice")} </span>
              <Price cents={offer.compareAtCents} />
            </s>
          )}
          <span className="text-xs whitespace-nowrap text-text-label max-md:w-full md:ms-auto">
            {offer?.inStock
              ? t("sellers", { count: sellerCount, n: formatNumber(sellerCount, locale) })
              : t("soldOut")}
          </span>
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
