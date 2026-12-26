"use client";

import { MessageSquareText, Star, ThumbsUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import { formatDate, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import {
  type ReviewFilter,
  useSellerMutation,
  useSellerReviews,
} from "@/modules/seller/use-seller";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";
import { ReplyBox, StoreAnswer } from "./questions-view";

type Review = components["schemas"]["Review"];
const FILTERS: ReviewFilter[] = ["all", "needs_reply", "high", "low"];

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** What buyers say about the store's offers, with public replies (A v2 · Seller reviews). */
export function ReviewsView() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [page, setPage] = useState(1);
  const { data } = useSellerReviews(filter, page);
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;
  const n = (v: number) => formatNumber(v, locale);

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("pages.reviews")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("reviewsSub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("repliesPublic")}</span>
      </div>

      {!data ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : (
        <>
          <section
            className={cn(card, "flex flex-wrap items-center gap-x-8 gap-y-4 p-5 max-md:p-4")}
          >
            <div className="flex flex-col items-start gap-1">
              <b className="text-[44px] leading-none font-extrabold tracking-tight tabular-nums">
                <Count value={data.summary.average} options={{ minimumFractionDigits: 1 }} />
              </b>
              <span className="flex" aria-hidden>
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={cn(
                      "size-4",
                      s <= Math.round(data.summary.average)
                        ? "fill-amber text-amber"
                        : "text-line-strong",
                    )}
                  />
                ))}
              </span>
              <span className="text-[12.5px] text-text-label">
                {t("ofFive", { count: data.summary.count, n: n(data.summary.count) })}
              </span>
            </div>
            <div className="flex min-w-60 flex-1 flex-col gap-1.5">
              {data.summary.bars.map((b) => (
                <div
                  key={b.stars}
                  className="flex items-center gap-2.5 text-[12.5px] text-text-support"
                >
                  <span className="flex w-6 items-center gap-0.5 tabular-nums">
                    {n(b.stars)}
                    <Star className="size-3 fill-amber text-amber" aria-hidden />
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
                    <motion.span
                      className="block h-full rounded-full bg-ink"
                      initial={{ width: 0 }}
                      animate={{ width: `${b.percent}%` }}
                      transition={{ duration: 0.4, ease: "easeOut" }}
                    />
                  </span>
                  <span className="w-9 text-end tabular-nums">
                    {t("percent", { n: n(b.percent) })}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex gap-6 max-md:w-full max-md:justify-around max-md:border-t max-md:border-line-divider max-md:pt-3">
              <span className="flex flex-col">
                <b className="text-2xl font-extrabold tabular-nums">
                  {t("percent", { n: n(data.summary.happyPercent) })}
                </b>
                <span className="text-[12.5px] text-text-label">{t("happyBuyers")}</span>
              </span>
              <span className="flex flex-col">
                <b className="text-2xl font-extrabold tabular-nums">
                  {t("percent", { n: n(data.summary.replyPercent) })}
                </b>
                <span className="text-[12.5px] text-text-label">{t("withReply")}</span>
              </span>
            </div>
          </section>

          <div
            role="group"
            aria-label={t("filterReviews")}
            className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
          >
            {FILTERS.map((f) => (
              <Chip key={f} pressed={filter === f} onClick={() => (setFilter(f), setPage(1))}>
                {t(`reviewFilters.${f}`)}
              </Chip>
            ))}
          </div>

          {data.reviews.length === 0 ? (
            <EmptyState
              icon={<MessageSquareText strokeWidth={1.8} />}
              title={t("nothingHere")}
              text={t(filter === "needs_reply" ? "allReplied" : "noReviewsHere")}
              action={null}
            />
          ) : (
            <div className="flex flex-col gap-3.5 max-md:gap-3">
              <AnimatePresence initial={false}>
                {data.reviews.map((r) => (
                  <motion.div
                    key={r.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                  >
                    <ReviewCard review={r} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-center gap-3 text-[13px] text-text-label">
              <Button
                variant="white"
                size="44"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {t("previous")}
              </Button>
              {t("pageOf", { page: n(page), pages: n(pages) })}
              <Button
                variant="white"
                size="44"
                disabled={page === pages}
                onClick={() => setPage(page + 1)}
              >
                {t("next")}
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function ReviewCard({ review: r }: { review: Review }) {
  const t = useTranslations("Seller");
  const product = useTranslations("Product");
  const locale = useLocale() as Locale;
  const reply = useSellerMutation((text: string) =>
    api.PUT("/api/seller/reviews/{id}/reply", { params: { path: { id: r.id } }, body: { text } }),
  );
  const version = [
    r.condition === "new"
      ? product("grades.new")
      : t("usedGrade", { grade: product(`grades.${r.grade ?? "good"}`) }),
    ...r.options.map((o) => o.value),
  ].join(" · ");

  return (
    <article className={cn(card, "flex flex-col gap-3 px-5 py-4.5 max-md:p-4")}>
      <Link href={`/p/${r.product.slug}`} className="flex items-center gap-3 hover:text-brand">
        <LineImage line={r.product} className="size-10 rounded-[10px]" />
        <span className="min-w-0">
          <b className="block text-[13.5px]">{r.product.title}</b>
          <span className="text-xs text-text-label">{version}</span>
        </span>
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill
          tone={r.stars >= 4 ? "green" : r.stars === 3 ? "grey" : "red"}
          className="gap-1"
        >
          <Count value={r.stars} />
          <Star className="size-3 fill-current" aria-hidden />
        </StatusPill>
        <b dir="auto" className="text-[14.5px]">
          {r.title}
        </b>
      </div>
      <p dir="auto" className="text-[13.5px] leading-normal text-text-body">
        {r.text}
      </p>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-label">
        <span>
          {r.author} · {formatDate(r.createdAt, locale, { day: "numeric", month: "short" })}
        </span>
        <span className="font-semibold text-success-text">{t("verifiedBuyer")}</span>
        {r.likes > 0 && (
          <span className="flex items-center gap-1">
            <ThumbsUp className="size-3.5" strokeWidth={1.8} aria-hidden />
            {t("foundHelpful", { count: r.likes, n: formatNumber(r.likes, locale) })}
          </span>
        )}
      </span>
      {r.reply ? (
        <StoreAnswer text={r.reply.text} note={t("youReplied")} />
      ) : (
        <ReplyBox
          label={t("yourReply")}
          placeholder={t("replyPlaceholder")}
          action={t("postReply")}
          pending={reply.isPending}
          onSend={(text, done) =>
            reply.mutate(text, {
              onSuccess: () => (notify.success(t("replyPosted")), done()),
              onError: () => notify.error(t("saveFailed")),
            })
          }
        />
      )}
    </article>
  );
}
