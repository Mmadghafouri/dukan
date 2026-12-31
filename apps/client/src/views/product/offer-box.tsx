import { Check, ChevronRight, PackageX, RotateCcw, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { AddOfferButton, AddToCartButton } from "@/modules/cart/add-to-cart";
import { CompareButton } from "@/modules/compare/compare-button";
import { SaveToList } from "@/modules/lists/save-to-list";
import { Chip } from "@/ui/chip";
import { storeInitials } from "@/views/store/store-card";
import type { Condition, Offer } from "./pick";

// One card with both parts on mobile, two cards on larger screens
export const offerColumn =
  "flex min-w-0 flex-col gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4";
const box =
  "flex flex-col gap-3 md:gap-3.5 md:rounded-[16px] md:border md:border-line-card md:bg-surface md:p-5";

/**
 * The chosen offer, the best one at first, and the other sellers of the same variant and condition,
 * each with Add to cart (on mobile the main one is in the buy bar) and, on desktop, Add to a list.
 */
export function OfferBox({
  slug,
  offer,
  others,
  condition,
  onChoose,
}: {
  /** The product's, for Add to a list. */
  slug: string;
  offer: Offer;
  others: Offer[];
  condition: Condition;
  onChoose: (id: string) => void;
}) {
  const t = useTranslations("ProductPage");
  const tp = useTranslations("Product");
  const locale = useLocale() as Locale;
  const n = (value: number, options?: Intl.NumberFormatOptions) =>
    formatNumber(value, locale, options);
  const { store, compareAtCents, priceCents, stock, handlingDays, warrantyMonths } = offer;

  const conditionOf = ({ grade }: Offer) =>
    grade ? t("usedGrade", { grade: tp(`grades.${grade}`) }) : tp("grades.new");
  // A store has no score or happy buyers before its first rating
  const score = ({ store: { rating } }: Offer) =>
    rating > 0 && n(rating, { minimumFractionDigits: 1 });
  const ticks = [
    offer.grade ? conditionOf(offer) : t("newBox"),
    warrantyMonths > 0 && t("warranty", { count: warrantyMonths, n: n(warrantyMonths) }),
    t("ships", { count: handlingDays, n: n(handlingDays) }),
  ].filter((tick) => tick !== false);

  return (
    <>
      <div className={box}>
        <div className="flex items-center gap-3 md:gap-2.5">
          <span
            aria-hidden
            className="flex size-11 flex-none items-center justify-center overflow-hidden rounded-lg bg-ink text-[13px] font-extrabold text-surface md:size-9.5 md:rounded-sm md:text-sm"
          >
            {store.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
              <img src={store.logo} alt="" className="size-full object-cover" />
            ) : (
              storeInitials(store.name)
            )}
          </span>
          <div className="min-w-0 flex-1">
            <Link
              href={`/s/${store.slug}`}
              className="inline-flex max-w-full items-center gap-0.5 rounded-sm text-[15px] font-bold hover:text-brand md:text-sm"
            >
              <bdi className="truncate">{store.name}</bdi>
              <ChevronRight
                className="size-4 flex-none md:size-3.5 rtl:-scale-x-100"
                strokeWidth={2}
                aria-hidden
              />
            </Link>
            {score(offer) && (
              <p className="text-[12.5px] text-text-label tabular-nums">
                {t("happy", { percent: n(store.happyPercent / 100, { style: "percent" }) })}
                {" · "}
                {score(offer)}
              </p>
            )}
          </div>
          {offer.best && (
            <span className="flex-none rounded-full bg-success-tint px-2.5 py-1 text-[11.5px] font-bold text-success-text">
              {t("best")}
            </span>
          )}
        </div>
        <ul className="flex flex-col gap-1.5 text-[13.5px] text-text-body md:gap-2 md:border-t md:border-line-card md:pt-3 md:text-[13px]">
          {ticks.map((tick) => (
            <li key={tick} className="flex items-center gap-2">
              <Check className="size-4 flex-none text-success-text" strokeWidth={2.4} aria-hidden />
              {tick}
            </li>
          ))}
        </ul>
        {offer.note && (
          <p className="rounded-lg bg-page p-3 text-[13px] leading-normal text-text-body md:rounded-md md:text-[12.5px]">
            <b className="mb-0.5 block text-ink">{t("note")}</b>
            {offer.note}
          </p>
        )}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <Price
            cents={priceCents}
            className="text-[26px] font-extrabold tracking-[-0.02em] md:text-[32px] md:leading-10"
          />
          {compareAtCents !== undefined && (
            <>
              <s className="text-sm text-text-label">
                <span className="sr-only">{tp("oldPrice")} </span>
                <Price cents={compareAtCents} />
              </s>
              <span className="rounded-full bg-brand px-2 py-0.75 text-[11.5px] font-bold text-surface tabular-nums max-md:hidden">
                <bdi dir="ltr">
                  <Count value={priceCents / compareAtCents - 1} options={{ style: "percent" }} />
                </bdi>
              </span>
            </>
          )}
          <span
            className={cn(
              "text-[12.5px] font-bold max-md:ms-auto md:w-full",
              stock < 5 ? "text-brand-deep" : "text-success-text",
            )}
          >
            {stock < 5 ? t("onlyLeft", { n: n(stock) }) : tp("inStock", { n: n(stock) })}
          </span>
        </div>
        <ul className="flex flex-col gap-2.5 rounded-lg bg-page p-3 text-[13px] text-text-body md:rounded-md">
          <li className="flex items-center gap-2">
            <Truck className="size-4 flex-none text-ink" strokeWidth={1.8} aria-hidden />
            {t("freeShipping")}
          </li>
          <li className="flex items-center gap-2">
            <RotateCcw className="size-4 flex-none text-ink" strokeWidth={1.8} aria-hidden />
            {t("returns")}
          </li>
        </ul>
        <AddToCartButton offer={offer} className="max-md:hidden" />
        <SaveToList slug={slug} look="button" className="max-md:hidden" />
        <CompareButton slug={slug} look="button" />
      </div>
      {others.length > 0 && (
        <section aria-labelledby="other-sellers" className={cn(box, "gap-1 md:gap-2")}>
          <h2 id="other-sellers" className="text-[13px] font-bold md:text-sm">
            {t(condition === "used" ? "otherUsed" : "otherNew", {
              count: others.length,
              n: n(others.length),
            })}
          </h2>
          <ul className="flex flex-col">
            {others.map((other) => (
              <li
                key={other.id}
                className="flex min-h-15 items-center gap-3 border-t border-line-divider py-2"
              >
                <div className="min-w-0 flex-1 text-[13.5px]">
                  <Link
                    href={`/s/${other.store.slug}`}
                    className="block truncate rounded-sm font-bold hover:text-brand"
                  >
                    <bdi>{other.store.name}</bdi>
                  </Link>
                  <span className="text-xs text-text-label tabular-nums">
                    {conditionOf(other)}
                    {score(other) && <> · {score(other)}</>}
                  </span>
                </div>
                <Price cents={other.priceCents} className="text-[15px] font-bold md:text-sm" />
                <Chip
                  pressed={false}
                  aria-label={`${t("choose")}, ${other.store.name}`}
                  onClick={() => onChoose(other.id)}
                  className="font-semibold max-md:h-11"
                >
                  {t("choose")}
                </Chip>
                <AddOfferButton offer={other} seller={other.store.name} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** In place of the offer when nobody has the choice in stock: what can be bought instead. */
export function SoldOutBox({
  inStock,
}: {
  inStock: { id: string; name: string; priceCents: number; pick: () => void }[];
}) {
  const t = useTranslations("ProductPage");
  const tp = useTranslations("Product");
  return (
    <div className={box}>
      <div className="flex items-center gap-3">
        <span className="flex size-11 flex-none items-center justify-center rounded-lg bg-page">
          <PackageX className="size-5" strokeWidth={1.8} aria-hidden />
        </span>
        <div className="min-w-0">
          <b className="block text-base">{tp("soldOut")}</b>
          <span className="text-[13px] text-text-label">{t("noOffer")}</span>
        </div>
      </div>
      {inStock.length > 0 && (
        <>
          <h2 className="text-[13px] font-bold">{t("available")}</h2>
          <ul className="flex flex-col gap-2">
            {inStock.map(({ id, name, priceCents, pick }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={pick}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-md bg-page px-3.5 py-2 text-start text-[13.5px] transition-colors duration-(--duration-fast) hover:bg-soft"
                >
                  <span className="min-w-0">{name}</span>
                  <Price cents={priceCents} className="font-bold" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
