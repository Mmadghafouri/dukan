"use client";

import { CheckCheck, MessageSquareText, Star } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { LineImage, useConditionLabel } from "@/modules/cart/line-parts";
import { ReviewForm } from "@/modules/reviews/review-form";
import {
  type Review,
  type ToReviewLine,
  useChangeReview,
  useMyReviews,
  useToReview,
} from "@/modules/reviews/use-reviews";
import { Button } from "@/ui/button";
import { ConfirmBox } from "@/ui/confirm-box";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { Tab, Tabs, TabsList, TabsPanel } from "@/ui/tabs";
import { notify } from "@/ui/toaster";

const card =
  "flex flex-col gap-3 rounded-2xl border border-line-card bg-surface p-5 max-md:rounded-3xl max-md:border-0 max-md:p-4";
const enter = { duration: 0.2, ease: "easeOut" } as const;

/** Delivered items to review and the buyer's published reviews (A v2 · My reviews, M-Reviews). */
export function MyReviewsView() {
  const t = useTranslations("MyReviews");
  const locale = useLocale() as Locale;
  const { data: lines } = useToReview();
  const { data: reviews } = useMyReviews();
  const [line, setLine] = useState<ToReviewLine | null>(null);
  const [editing, setEditing] = useState<Review | null>(null);
  const n = (value: number) => formatNumber(value, locale);
  const todo = lines?.length ?? 0;

  return (
    <>
      <div className="max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
          {t("title")}
        </h1>
        <p className="mt-1.5 text-sm text-text-label tabular-nums max-md:mt-0 max-md:text-[12.5px]">
          <span className="max-md:hidden">{t("subtitle")}</span>
          {lines && <span className="md:hidden">{t("toWrite", { n: n(todo) })}</span>}
        </p>
      </div>

      <Tabs defaultValue="todo" className="flex flex-col gap-5 max-md:gap-3">
        <TabsList>
          <Tab value="todo">{t("todoTab", { n: n(todo) })}</Tab>
          <Tab value="published">{t("publishedTab", { n: n(reviews?.length ?? 0) })}</Tab>
        </TabsList>

        <TabsPanel value="todo" className="flex flex-col gap-3.5 max-md:gap-2.5">
          {!lines ? (
            <Skeleton className="h-24 rounded-2xl max-md:rounded-3xl" />
          ) : todo === 0 ? (
            <EmptyState
              icon={<CheckCheck aria-hidden />}
              title={t("caughtUp")}
              text={t("caughtUpText")}
              action={null}
            />
          ) : (
            <AnimatePresence initial={false} mode="popLayout">
              {lines.map((l) => (
                <ToReviewCard key={`${l.package}-${l.offer}`} line={l} onWrite={() => setLine(l)} />
              ))}
            </AnimatePresence>
          )}
        </TabsPanel>

        <TabsPanel value="published" className="flex flex-col gap-3.5 max-md:gap-2.5">
          {!reviews ? (
            <Skeleton className="h-44 rounded-2xl max-md:rounded-3xl" />
          ) : reviews.length === 0 ? (
            <EmptyState
              icon={<MessageSquareText aria-hidden />}
              title={t("none")}
              text={t("noneText")}
              action={null}
            />
          ) : (
            <AnimatePresence initial={false} mode="popLayout">
              {reviews.map((r) => (
                <PublishedCard key={r.id} review={r} onEdit={() => setEditing(r)} />
              ))}
            </AnimatePresence>
          )}
        </TabsPanel>
      </Tabs>

      <ReviewForm
        line={line}
        review={editing}
        onClose={() => {
          setLine(null);
          setEditing(null);
        }}
      />
    </>
  );
}

function ToReviewCard({ line, onWrite }: { line: ToReviewLine; onWrite: () => void }) {
  const t = useTranslations("MyReviews");
  const locale = useLocale() as Locale;
  const delivered = formatDate(line.deliveredAt, locale, { day: "numeric", month: "short" });
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={enter}
      className={cn(card, "flex-row flex-wrap items-center gap-3.5")}
    >
      <LineImage line={line} className="size-14 rounded-[12px]" />
      <span className="min-w-50 flex-1 text-[12.5px] text-text-label max-md:min-w-0">
        <Link href={`/p/${line.productSlug}`} className="block text-[14.5px] font-bold text-ink">
          {line.title}
        </Link>
        {t("lineMeta", { number: line.orderNumber, store: line.store.name, date: delivered })}
      </span>
      <Button size="44" onClick={onWrite} className="max-md:w-full">
        {t("write")}
      </Button>
    </motion.article>
  );
}

function PublishedCard({ review, onEdit }: { review: Review; onEdit: () => void }) {
  const t = useTranslations("MyReviews");
  const te = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const condition = useConditionLabel();
  const change = useChangeReview();
  const [confirming, setConfirming] = useState(false);
  const bought = [...review.options.map((o) => o.value), condition(review), review.store.name];

  function remove() {
    change.mutate(
      { id: review.id },
      {
        onSuccess: () => notify.success(t("deleted")),
        onError: () => notify.error(te("failed")),
      },
    );
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={enter}
      className={card}
    >
      <div className="flex items-center gap-3.5">
        <LineImage line={review.product} className="size-12 rounded-[12px]" />
        <span className="min-w-0 flex-1 text-[12.5px] text-text-label">
          <Link
            href={`/p/${review.product.slug}`}
            className="block truncate text-[14.5px] font-bold text-ink"
          >
            {review.product.title}
          </Link>
          {bought.join(" · ")}
        </span>
        <span className="text-[12.5px] text-text-label max-md:hidden">
          {formatDate(review.createdAt, locale, { day: "numeric", month: "short" })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="flex gap-0.5" aria-hidden>
          {[1, 2, 3, 4, 5].map((i) => (
            <Star
              key={i}
              className={cn(
                "size-4",
                i <= review.stars ? "fill-amber text-amber" : "fill-line-control text-line-control",
              )}
              strokeWidth={0}
            />
          ))}
        </span>
        <span className="sr-only">{te("starsN", { count: review.stars })}</span>
        <b dir="auto" className="text-[15px] max-md:w-full">
          {review.title}
        </b>
      </div>
      <p
        dir="auto"
        className="text-sm leading-relaxed whitespace-pre-line text-text-body max-md:text-[13.5px]"
      >
        {review.text}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-text-label">
        <span className="rounded-full bg-navy-tint px-2 py-0.75 text-[11.5px] font-bold text-navy-text">
          {te("verifiedBuyer")}
        </span>
        <span className="tabular-nums">
          {t("helpful", { count: review.likes, n: formatNumber(review.likes, locale) })}
        </span>
        <span className="md:hidden">
          {formatDate(review.createdAt, locale, { day: "numeric", month: "short" })}
        </span>
        <span className="flex gap-4 max-md:w-full md:ms-auto">
          <button
            type="button"
            onClick={onEdit}
            className="cursor-pointer font-semibold text-text-body hover:text-ink"
          >
            {t("edit")}
          </button>
          <button
            type="button"
            aria-expanded={confirming}
            onClick={() => setConfirming(!confirming)}
            className="cursor-pointer font-semibold text-brand-deep"
          >
            {t("delete")}
          </button>
        </span>
      </div>
      <AnimatePresence initial={false}>
        {confirming && (
          <ConfirmBox
            title={t("deleteQ")}
            text={t("deleteText")}
            confirmLabel={t("delete")}
            cancelLabel={t("keep")}
            onConfirm={remove}
            onCancel={() => setConfirming(false)}
          />
        )}
      </AnimatePresence>
    </motion.article>
  );
}
