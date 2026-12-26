"use client";

import { MessageSquareText, Star } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Avatar } from "@/components/avatar";
import { Count } from "@/components/count";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { type Review, useStoreReviews } from "@/modules/reviews/use-reviews";
import { useTranslate } from "@/modules/translations/use-translate";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";

const box = "rounded-3xl bg-surface p-4 md:rounded-[20px] md:border md:border-line-card md:p-6";
const DAY = 24 * 60 * 60 * 1000;

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            "size-3.5",
            i <= value ? "fill-amber text-amber" : "fill-line-control text-line-control",
            className,
          )}
          strokeWidth={0}
        />
      ))}
    </span>
  );
}

/** "3 days ago", "1 week ago", in the reader's language. */
function useAgo() {
  const locale = useLocale() as Locale;
  // Kurdish borrows Arabic locale data, as in i18n/format
  const format = new Intl.RelativeTimeFormat(locale === "ckb" ? "ar" : locale, { numeric: "auto" });
  return (iso: string) => {
    const days = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / DAY));
    if (days < 7) return format.format(-days, "day");
    if (days < 30) return format.format(-Math.floor(days / 7), "week");
    if (days < 365) return format.format(-Math.floor(days / 30), "month");
    return format.format(-Math.floor(days / 365), "year");
  };
}

/**
 * What buyers say about the seller (A v2 · Seller storefront, M-Store Reviews tab): the rating
 * breakdown with happy buyers and cancelled orders, beside the reviews of what it sold.
 */
export function StoreReviews({
  slug,
  name,
  className,
}: {
  slug: string;
  name: string;
  className?: string;
}) {
  const t = useTranslations("Store");
  const te = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const { data, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } = useStoreReviews(slug);
  const summary = data?.pages[0]?.summary;
  const reviews = data?.pages.flatMap((p) => p.reviews) ?? [];
  const n = (value: number) => formatNumber(value, locale);
  // Most buyers rate without writing: say so, rather than leave the stretched card blank (QA B21)
  const silent = summary && !hasNextPage ? summary.count - reviews.length : 0;
  const percent = (value: number, digits = 0) =>
    formatNumber(value / 100, locale, { style: "percent", maximumFractionDigits: digits });

  return (
    <section
      id="store-reviews"
      aria-labelledby="store-reviews-title"
      className={cn("grid gap-3 md:grid-cols-[21.25rem_minmax(0,1fr)] md:gap-6", className)}
    >
      <div className="max-md:hidden md:col-span-2">
        <h2 id="store-reviews-title" className="text-xl font-extrabold">
          {t("reviewsTitle")}
        </h2>
        <p className="mt-1 text-sm text-text-label">{t("reviewsText", { name })}</p>
      </div>

      {summary ? (
        <div className={cn(box, "flex flex-col gap-3.5 max-md:gap-2.5")}>
          <h2 className="sr-only md:hidden">{t("reviewsTitle")}</h2>
          <div className="flex items-end gap-3">
            <b className="text-5xl leading-none font-extrabold tracking-[-0.03em] tabular-nums max-md:text-[40px]">
              <Count
                value={summary.average}
                options={{
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                }}
              />
            </b>
            <span className="flex flex-col gap-0.5 pb-1">
              <Stars value={Math.round(summary.average)} />
              <span className="text-[12.5px] text-text-label">
                {t("ratings", { count: summary.count, n: n(summary.count) })}
              </span>
            </span>
          </div>
          <ul className="flex flex-col gap-2 max-md:gap-1.5" aria-label={te("breakdown")}>
            {summary.bars.map((bar) => (
              <li
                key={bar.stars}
                className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.5rem] items-center gap-2.5 text-[13px] max-md:grid-cols-[1.875rem_minmax(0,1fr)_2.125rem] max-md:gap-2 max-md:text-[12.5px]"
              >
                <span className="flex items-center gap-1 text-text-body tabular-nums">
                  {n(bar.stars)}
                  <Star className="size-3 fill-amber text-amber" strokeWidth={0} aria-hidden />
                  <span className="sr-only">{te("starsN", { count: bar.stars })}</span>
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-line-divider max-md:h-1.5">
                  <motion.span
                    initial={false}
                    animate={{ width: `${bar.percent}%` }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="block h-full rounded-full bg-amber"
                  />
                </span>
                <span className="text-end text-text-label tabular-nums">
                  {percent(bar.percent)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-auto grid grid-cols-2 gap-2.5 max-md:gap-2">
            <span className="rounded-[14px] bg-success-tint p-3 text-[12.5px] text-success-text max-md:px-3 max-md:py-2.5">
              <b className="block text-lg tabular-nums max-md:text-base">
                {percent(summary.happyPercent)}
              </b>
              {t("happy")}
            </span>
            <span className="rounded-[14px] bg-page p-3 text-[12.5px] text-text-support max-md:px-3 max-md:py-2.5">
              <b className="block text-lg text-ink tabular-nums max-md:text-base">
                {percent(summary.cancelPercent, 1)}
              </b>
              {t("cancelled")}
            </span>
          </div>
        </div>
      ) : (
        <Skeleton className="h-80 rounded-3xl md:rounded-[20px]" />
      )}

      <div className="flex min-w-0 flex-col gap-3">
        {isPending ? (
          <Skeleton className="h-80 rounded-3xl md:rounded-[20px]" />
        ) : reviews.length === 0 ? (
          <EmptyState
            icon={<MessageSquareText aria-hidden />}
            title={te("noReviews")}
            text={t("noReviewsText")}
            action={null}
            className="h-full justify-center max-md:rounded-3xl"
          />
        ) : (
          <ul className="flex h-full flex-col gap-2.5 md:gap-0 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:px-6 md:py-1.5">
            <AnimatePresence initial={false}>
              {reviews.map((review) => (
                <ReviewRow key={review.id} review={review} />
              ))}
            </AnimatePresence>
            {silent > 0 && (
              <li className="flex flex-1 flex-col items-center justify-center gap-1.5 border-line-divider py-6 text-center not-first:border-t max-md:rounded-3xl max-md:bg-surface max-md:p-5">
                <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-page">
                  <Star className="size-5 fill-amber text-amber" strokeWidth={0} aria-hidden />
                </span>
                <b className="text-base font-extrabold tabular-nums">
                  {t("silentCount", { n: n(silent) })}
                </b>
                <span className="max-w-64 text-[13px] text-text-label">
                  {t("silentWho", { name })}
                </span>
              </li>
            )}
          </ul>
        )}
        {hasNextPage && (
          <Button
            variant="white"
            size="44"
            aria-busy={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {te("moreReviews")}
          </Button>
        )}
      </div>
    </section>
  );
}

function ReviewRow({ review }: { review: Review }) {
  const t = useTranslations("Store");
  const te = useTranslations("Engage");
  const ago = useAgo();
  const { translated, control } = useTranslate("review", review.id, review.lang);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3.5 border-line-divider py-4.5 not-first:border-t max-md:flex max-md:flex-col max-md:gap-2 max-md:rounded-3xl max-md:border-0 max-md:bg-surface max-md:p-4"
    >
      <span className="flex items-center gap-2.5 md:contents">
        <Avatar
          name={review.author}
          url={null}
          className="size-11 text-sm max-md:size-9 max-md:text-[12.5px]"
        />
        <span className="min-w-0 flex-1 md:hidden">
          <b className="block text-sm">{review.author}</b>
          <span className="text-[12.5px] text-text-label">{ago(review.createdAt)}</span>
        </span>
        <span className="md:hidden">
          <Stars value={review.stars} />
        </span>
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 max-md:hidden">
          <b className="text-sm">{review.author}</b>
          <Stars value={review.stars} />
          <span className="text-[12.5px] text-text-label">
            {ago(review.createdAt)} · {t("bought", { title: review.product.title })}
          </span>
        </div>
        <span className="sr-only">{te("starsN", { count: review.stars })}</span>
        <span className="text-[12.5px] font-semibold text-text-support md:hidden">
          {t("boughtShort", { title: review.product.title })}
        </span>
        <p dir="auto" className="text-sm leading-[1.5] text-text-body max-md:text-[13.5px]">
          {translated?.text ?? review.text}
        </p>
        {control}
      </div>
    </motion.li>
  );
}
