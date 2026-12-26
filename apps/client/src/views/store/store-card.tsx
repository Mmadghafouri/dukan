"use client";

import { BadgeCheck, Share2, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { formatMonth, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { useShare } from "@/lib/use-share";
import { cn } from "@/lib/utils";

export type Store = components["schemas"]["Store"];

/** "TH" for TechHaus, "MH" for Mobile Hub; scripts without capitals give their first letter. */
export const storeInitials = (name: string) =>
  (name.match(/\p{Lu}/gu) ?? [...name.trim()].slice(0, 1)).slice(0, 2).join("");

/** The store's name, place and figures; on large screens also the links to its sections. */
export function StoreCard({ store }: { store: Store }) {
  const t = useTranslations("Store");
  const locale = useLocale() as Locale;
  const { name, logo, city, startedAt, trust, productCount } = store;
  const n = (value: number, options?: Intl.NumberFormatOptions) =>
    formatNumber(value, locale, options);

  const share = useShare();

  // Before its first rating a store has no score or happy buyers to show
  const figures = [
    trust.ratingCount > 0 && {
      value: (
        <>
          <Count value={trust.rating} options={{ minimumFractionDigits: 1 }} />
          <Star className="size-4 fill-amber text-amber" aria-hidden />
        </>
      ),
      label: t("ratings", { count: trust.ratingCount, n: n(trust.ratingCount) }),
    },
    trust.ratingCount > 0 && {
      value: n(trust.happyPercent / 100, { style: "percent" }),
      label: t("happy"),
    },
    trust.handlingDays !== undefined && {
      value: t("days", { count: trust.handlingDays, n: n(trust.handlingDays) }),
      label: t("shipping"),
    },
    { value: n(trust.soldCount), label: t("sales", { count: trust.soldCount }), wide: true },
    trust.replyHours !== undefined && {
      value: t("hours", { count: trust.replyHours, n: n(trust.replyHours) }),
      label: t("reply"),
      wide: true,
    },
  ].filter((figure) => !!figure);

  return (
    <section
      aria-labelledby="store-name"
      className="rounded-3xl bg-surface max-md:p-4 md:rounded-[20px] md:border md:border-line-card"
    >
      <div className="flex items-center gap-3 md:gap-5 md:px-7 md:py-6">
        <span
          aria-hidden
          className="flex size-15 flex-none items-center justify-center overflow-hidden rounded-xl bg-ink text-xl font-extrabold text-surface md:size-22 md:rounded-3xl md:text-[28px]"
        >
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
            <img src={logo} alt="" className="size-full object-cover" />
          ) : (
            storeInitials(name)
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 md:flex-wrap md:gap-2.5">
            <h1
              id="store-name"
              className="min-w-0 text-xl leading-6.5 font-extrabold tracking-[-0.02em] wrap-anywhere md:text-[30px] md:leading-9 rtl:tracking-normal"
            >
              <bdi>{name}</bdi>
            </h1>
            <span className="flex flex-none items-center gap-1.5 text-xs font-bold text-navy-text md:h-6.5 md:rounded-full md:bg-navy-tint md:px-2.5">
              <BadgeCheck className="size-4.5 md:size-3.5" strokeWidth={2} aria-hidden />
              <span className="max-md:sr-only">{t("verified")}</span>
            </span>
          </div>
          <p className="mt-0.5 text-[12.5px] text-text-label md:mt-1 md:text-sm">
            {city && (
              <>
                <bdi>{city}</bdi>
                {" · "}
              </>
            )}
            {t("since", {
              date: formatMonth(startedAt, locale),
            })}
          </p>
        </div>
        <button
          type="button"
          aria-label={t("share")}
          onClick={() => share(name)}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-soft transition-colors duration-(--duration-fast) hover:border-text-label md:rounded-md md:border md:border-line-control md:bg-surface"
        >
          <Share2 className="size-4.5" strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      {/* Mobile shows the first three */}
      <dl className="grid auto-cols-fr grid-flow-col max-md:mt-3.5 max-md:text-center md:border-t md:border-line-divider">
        {figures.map(({ value, label, wide }) => (
          <div
            key={label}
            className={cn(
              "flex min-w-0 flex-col-reverse justify-end gap-0.5 border-line-divider px-1 not-first:border-s md:px-4 md:py-4 lg:px-6",
              wide && "max-md:hidden",
            )}
          >
            <dt className="text-[12.5px] text-text-label">{label}</dt>
            <dd className="flex items-center gap-1 text-[17px] font-bold tabular-nums max-md:justify-center md:gap-1.5 md:text-xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <nav
        aria-label={t("sections")}
        className="flex gap-7 border-t border-line-divider px-7 text-sm max-md:hidden"
      >
        <a
          href="#store-products"
          className="flex h-12 items-center gap-1.5 font-bold shadow-[inset_0_-2px_0_var(--color-brand)]"
        >
          {t("products")}
          <span className="text-xs font-semibold text-text-label">
            <Count value={productCount} />
          </span>
        </a>
        <a
          href="#store-reviews"
          className="flex h-12 items-center gap-1.5 font-semibold text-text-support hover:text-ink"
        >
          {t("ratingsTab")}
          <span className="text-xs font-semibold text-text-label">
            <Count value={trust.ratingCount} />
          </span>
        </a>
        <a
          href="#store-about"
          className="flex h-12 items-center font-semibold text-text-support hover:text-ink"
        >
          {t("about")}
        </a>
      </nav>
    </section>
  );
}
