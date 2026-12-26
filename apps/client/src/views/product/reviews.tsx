"use client";

import { Flag, MessageSquareText, Minus, Plus, Star } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import { formatDate, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useSignInFirst } from "@/modules/auth/use-sign-in-first";
import { useConditionLabel } from "@/modules/cart/line-parts";
import { ReviewForm } from "@/modules/reviews/review-form";
import {
  REVIEW_FILTERS,
  REVIEW_SORTS,
  type Review,
  type ReviewFilter,
  type ReviewSort,
  type ReviewSummary,
  type ToReviewLine,
  useMyReviews,
  useProductReviews,
  useReportReview,
  useToReview,
} from "@/modules/reviews/use-reviews";
import { useTranslate } from "@/modules/translations/use-translate";
import { VoteButtons, voteClass } from "@/modules/votes/vote-buttons";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { notify } from "@/ui/toaster";

const card = "rounded-3xl bg-surface p-4 md:rounded-[16px] md:border md:border-line-card md:p-6";
const enter = { duration: 0.2, ease: "easeOut" } as const;

/** The reviews section of the product page (A v2 · Product page, M-Product). */
export function Reviews({ slug }: { slug: string }) {
  const t = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const [sort, setSort] = useState<ReviewSort>("newest");
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const { data, isPending, fetchNextPage, hasNextPage, isFetchingNextPage } = useProductReviews(
    slug,
    sort,
    filter,
  );
  const { write, form } = useWriteAction(slug);
  const summary = data?.pages[0]?.summary;
  const reviews = data?.pages.flatMap((p) => p.reviews) ?? [];
  const n = (value: number) => formatNumber(value, locale);

  return (
    <section
      id="reviews"
      aria-labelledby="reviews-title"
      className="grid scroll-mt-20 items-start gap-6 max-md:gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4 md:scroll-mt-16 md:grid-cols-[18.75rem_minmax(0,1fr)]"
    >
      {/* Stays in view under the section links while a long list of reviews scrolls */}
      <div className={cn(card, "flex flex-col gap-3.5 max-md:p-0 md:sticky md:top-16")}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="reviews-title" className="text-base font-extrabold md:text-lg">
            {t("reviews")}
          </h2>
          {summary && summary.count > 0 && (
            <span className="text-[12.5px] text-text-label tabular-nums md:hidden">
              {t("countRecommend", {
                n: n(summary.count),
                percent: n(summary.recommendPercent),
              })}
            </span>
          )}
        </div>
        {summary ? <Summary summary={summary} /> : <Skeleton className="h-40" />}
        <div className="flex flex-col gap-2 max-md:hidden">{write}</div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t("filterReviews")}
            className="-mx-4 flex min-w-0 flex-1 [scrollbar-width:none] gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
          >
            {REVIEW_FILTERS.map((f) => (
              <Chip key={f} pressed={filter === f} onClick={() => setFilter(f)}>
                {t(`filters.${f}`)}
              </Chip>
            ))}
          </div>
          <Select
            aria-label={t("sortReviews")}
            value={sort}
            onValueChange={(v) => v && setSort(v as ReviewSort)}
            items={REVIEW_SORTS.map((s) => ({ value: s, label: t(`sorts.${s}`) }))}
            className="h-9 w-44 text-[13px] max-md:h-11 max-md:w-full"
          />
        </div>

        {isPending ? (
          <>
            <Skeleton className="h-44 rounded-2xl" />
            <Skeleton className="h-44 rounded-2xl" />
          </>
        ) : reviews.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-page p-6 text-center md:border md:border-line-card md:bg-surface">
            <span className="flex size-12 items-center justify-center rounded-[14px] bg-soft text-text-support">
              <MessageSquareText className="size-5.5" strokeWidth={1.8} aria-hidden />
            </span>
            <b className="text-[15px]">{t(filter === "all" ? "noReviews" : "noMatches")}</b>
            <span className="text-[13px] text-text-label">
              {t(filter === "all" ? "noReviewsText" : "noMatchesText")}
            </span>
            {filter !== "all" && (
              <Button variant="white" size="44" onClick={() => setFilter("all")}>
                {t("showAll")}
              </Button>
            )}
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </AnimatePresence>
        )}

        {hasNextPage && (
          <Button
            variant="white"
            size="44"
            aria-busy={isFetchingNextPage}
            onClick={() => fetchNextPage()}
            className="max-md:bg-soft"
          >
            {t("moreReviews")}
          </Button>
        )}
        {/* Most buyers rate without writing: say so under the last written review, rather than
            leave "2,148 ratings" beside two reviews unexplained */}
        {filter === "all" && !hasNextPage && summary && summary.count > reviews.length && (
          <p className="flex items-center justify-center gap-2 py-2 text-center text-[13px] text-text-label">
            <Star className="size-4 flex-none fill-amber text-amber" strokeWidth={0} aria-hidden />
            {t("silentNote", { n: n(summary.count - reviews.length) })}
          </p>
        )}
        <div className="flex flex-col gap-2 md:hidden">{write}</div>
      </div>
      {form}
    </section>
  );
}

function Summary({ summary }: { summary: ReviewSummary }) {
  const t = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const average = formatNumber(summary.average, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <div className="flex flex-col gap-3.5 max-md:flex-row max-md:items-center max-md:gap-4">
      <div className="flex items-baseline gap-2 max-md:flex-col max-md:items-center max-md:gap-0.5">
        <b className="text-[44px] leading-none font-extrabold tracking-[-0.03em] tabular-nums max-md:text-[40px]">
          {average}
        </b>
        <span className="text-[13px] text-text-label max-md:hidden">
          {t("ofFive", { count: summary.count, n: n(summary.count) })}
        </span>
        <Stars value={Math.round(summary.average)} className="md:hidden" />
      </div>
      <ul className="flex flex-1 flex-col gap-1.5 max-md:gap-1" aria-label={t("breakdown")}>
        {summary.bars.map((bar) => (
          <li
            key={bar.stars}
            className="flex items-center gap-2 text-[12.5px] text-text-support max-md:text-[11.5px] max-md:text-text-label"
          >
            <span className="w-3 tabular-nums">{n(bar.stars)}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-divider">
              <motion.span
                initial={false}
                animate={{ width: `${bar.percent}%` }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="block h-full rounded-full bg-amber"
              />
            </span>
            <span className="w-8.5 text-end tabular-nums">
              <Count value={bar.percent / 100} options={{ style: "percent" }} />
            </span>
            <span className="sr-only">{t("starsN", { count: bar.stars })}</span>
          </li>
        ))}
      </ul>
      {summary.count > 0 && (
        <span className="text-[13px] font-semibold text-success-text max-md:hidden">
          {t("recommend", { percent: n(summary.recommendPercent) })}
        </span>
      )}
    </div>
  );
}

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("flex gap-px", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            "size-3.5",
            i <= value ? "fill-amber text-amber" : "fill-line-control text-line-control",
          )}
          strokeWidth={0}
        />
      ))}
    </span>
  );
}

/**
 * Write a review: a visitor signs in first; only buyers with a delivered, unreviewed item can.
 * A buyer who has reviewed every item they bought gets Edit your review instead.
 */
function useWriteAction(slug: string) {
  const t = useTranslations("Engage");
  const signedIn = useSignInFirst();
  const { data: lines } = useToReview(slug);
  const { data: myReviews } = useMyReviews();
  const [line, setLine] = useState<ToReviewLine | null>(null);
  const [editing, setEditing] = useState<Review | null>(null);
  const next = lines?.[0];
  const mine = next ? undefined : myReviews?.find((r) => r.product.slug === slug);

  function open() {
    if (!signedIn()) return;
    if (next) setLine(next);
    else if (mine) setEditing(mine);
    else notify.info(t("onlyBuyers"), { description: t("onlyBuyersText") });
  }

  // The button shows in two places (desktop summary, mobile foot); the form opens once
  const write = (
    <>
      <Button
        variant="white"
        size="44"
        onClick={open}
        className="border-brand font-bold text-brand-text hover:border-brand-deep hover:text-brand-deep max-md:border-transparent max-md:bg-ink max-md:text-surface max-md:hover:text-surface"
      >
        {t(mine ? "editReview" : "writeReview")}
      </Button>
      {!mine && (
        <span className="-mt-0.5 text-xs text-text-label max-md:text-center">
          {t("verifiedOnly")}
        </span>
      )}
    </>
  );
  const close = () => {
    setLine(null);
    setEditing(null);
  };
  return { write, form: <ReviewForm line={line} review={editing} onClose={close} /> };
}

function ReviewCard({ review }: { review: Review }) {
  const t = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const condition = useConditionLabel();
  const signedIn = useSignInFirst();
  const report = useReportReview();
  const [reported, setReported] = useState(false);
  const bought = [...review.options.map((o) => o.value), condition(review), review.store.name];
  const { translated, control } = useTranslate("review", review.id, review.lang);
  // The words shown: the reader's translation once pressed, else as written
  const words = translated ?? review;
  const pros = words.pros ?? review.pros;
  const cons = words.cons ?? review.cons;

  function flag() {
    if (reported || !signedIn()) return;
    setReported(true);
    report.mutate(review.id, {
      onSuccess: () => notify.success(t("reported")),
      onError: () => {
        setReported(false);
        notify.error(t("failed"));
      },
    });
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={enter}
      className="flex flex-col gap-2.5 rounded-[16px] border border-line-card bg-surface p-5 max-md:gap-2 max-md:border-0 max-md:bg-page max-md:p-3.5"
    >
      <div className="flex flex-wrap items-center gap-2.5 max-md:gap-1.5">
        <span className="inline-flex items-center gap-0.75 rounded-full bg-success-tint px-2 py-0.75 text-[11.5px] font-bold text-success-text tabular-nums max-md:hidden">
          <Count value={review.stars} />
          <Star className="size-2.75 fill-current" strokeWidth={0} aria-hidden />
        </span>
        <Stars value={review.stars} className="md:hidden" />
        <span className="sr-only">{t("starsN", { count: review.stars })}</span>
        <b dir="auto" className="text-[15px] max-md:order-last max-md:w-full max-md:text-[14.5px]">
          {words.title ?? review.title}
        </b>
        <span className="text-xs text-text-label md:ms-auto">
          {review.author} ·{" "}
          {formatDate(review.createdAt, locale, { day: "numeric", month: "short" })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-navy-tint px-2 py-0.75 text-[11.5px] font-bold text-navy-text max-md:bg-success-tint max-md:text-success-text">
          {t("verifiedBuyer")}
        </span>
        <span className="rounded-full bg-soft px-2 py-0.75 text-[11.5px] font-bold text-text-body max-md:bg-transparent max-md:p-0 max-md:text-[12.5px] max-md:font-normal max-md:text-text-label">
          {bought.join(" · ")}
        </span>
      </div>
      <p
        dir="auto"
        className="text-sm leading-relaxed whitespace-pre-line text-text-body max-md:text-[13.5px]"
      >
        {words.text}
      </p>
      {(pros.length > 0 || cons.length > 0) && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] max-md:flex-col">
          {pros.length > 0 && (
            <span className="flex items-center gap-1.5 text-success-text">
              <Plus className="size-3.5 flex-none" strokeWidth={1.8} aria-label={t("pros")} />
              {pros.join(", ")}
            </span>
          )}
          {cons.length > 0 && (
            <span className="flex items-center gap-1.5 text-brand-deep">
              <Minus className="size-3.5 flex-none" strokeWidth={1.8} aria-label={t("cons")} />
              {cons.join(", ")}
            </span>
          )}
        </div>
      )}
      {control}
      {review.photos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t("photos")}>
          {review.photos.map((src, i) => (
            <li key={src}>
              <a href={src} target="_blank" rel="noreferrer" className="block rounded-md">
                {/* eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first */}
                <img
                  src={src}
                  alt={t("photoN", { n: i + 1 })}
                  loading="lazy"
                  className="size-16 rounded-md bg-page object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2 max-md:gap-1 max-md:border-t max-md:border-line-card">
        <span className="me-1 text-[12.5px] text-text-label max-md:me-auto">{t("helpfulQ")}</span>
        <VoteButtons
          kind="review"
          id={review.id}
          initial={{ likes: review.likes, dislikes: review.dislikes, myVote: review.myVote }}
        />
        <button
          type="button"
          onClick={flag}
          aria-disabled={reported}
          aria-label={reported ? t("reported") : t("reportReview")}
          className={cn(
            voteClass,
            "border-0 text-text-label md:ms-auto",
            reported && "cursor-default",
          )}
        >
          <Flag className="size-3.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
          {t(reported ? "reportedShort" : "report")}
        </button>
      </div>
    </motion.article>
  );
}
