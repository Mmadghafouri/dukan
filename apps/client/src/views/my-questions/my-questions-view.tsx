"use client";

import { MessageCircleQuestion } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import { type MyQuestion, useMyQuestions } from "@/modules/questions/use-questions";
import { buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { Tab, Tabs, TabsList } from "@/ui/tabs";

type Tab = "asked" | "answered";
const badgeTint = {
  seller: "bg-pill-red text-pill-red-text",
  store: "bg-pill-red text-pill-red-text",
  verified_buyer: "bg-pill-green text-pill-green-text",
};

/** Questions the buyer asked and answers they gave (A v2 · My questions, M-Questions). */
export function MyQuestionsView() {
  const t = useTranslations("MyQuestions");
  const locale = useLocale() as Locale;
  const [tab, setTab] = useState<Tab>("asked");
  const { data } = useMyQuestions(tab);
  const n = (value: number) => formatNumber(value, locale);
  const total = data ? data.askedCount + data.answeredCount : 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div className="max-md:flex max-md:w-full max-md:items-baseline max-md:justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label tabular-nums max-md:mt-0 max-md:text-[12.5px]">
            <span className="max-md:hidden">{t("subtitle")}</span>
            {data && <span className="md:hidden">{t("count", { count: total, n: n(total) })}</span>}
          </p>
        </div>
        <Link href="/search" className={cn(buttonVariants({ variant: "white" }), "max-md:hidden")}>
          {t("askAbout")}
        </Link>
      </div>

      <Tabs value={tab} onValueChange={(value: Tab) => setTab(value)}>
        <TabsList>
          <Tab value="asked">{t("askedTab", { n: n(data?.askedCount ?? 0) })}</Tab>
          <Tab value="answered">{t("answeredTab", { n: n(data?.answeredCount ?? 0) })}</Tab>
        </TabsList>
      </Tabs>

      <div className="flex flex-col gap-3.5 max-md:gap-2.5">
        {!data ? (
          <Skeleton className="h-52 rounded-2xl max-md:rounded-3xl" />
        ) : data.questions.length === 0 ? (
          <EmptyState
            icon={<MessageCircleQuestion aria-hidden />}
            title={t(tab === "asked" ? "noneAsked" : "noneAnswered")}
            text={t(tab === "asked" ? "noneAskedText" : "noneAnsweredText")}
            action={null}
          />
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {data.questions.map((q) => (
              <QuestionCard key={q.id} question={q} tab={tab} />
            ))}
          </AnimatePresence>
        )}
      </div>
    </>
  );
}

function QuestionCard({ question: q, tab }: { question: MyQuestion; tab: Tab }) {
  const t = useTranslations("MyQuestions");
  const te = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const answers = te("answers", { count: q.answerCount, n: n(q.answerCount) });
  const asked = formatDate(q.createdAt, locale, { day: "numeric", month: "short" });
  const href = `/p/${q.product.slug}#questions`;
  const a = q.featured;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="flex flex-col gap-3.5 rounded-2xl border border-line-card bg-surface p-5 max-md:gap-2.5 max-md:rounded-3xl max-md:border-0 max-md:p-4"
    >
      <Link href={href} className="flex min-w-0 items-center gap-3">
        <LineImage line={q.product} className="size-10 rounded-[10px] max-md:size-11" />
        <span className="truncate text-[13px] text-text-label">{q.product.title}</span>
      </Link>
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden
          className="flex size-7 flex-none items-center justify-center rounded-[8px] bg-brand-tint text-[13px] font-extrabold text-brand"
        >
          {te("q")}
        </span>
        <div className="min-w-0 flex-1">
          <p dir="auto" className="text-[15px] font-bold">
            {q.text}
          </p>
          <span className="text-[12.5px] text-text-label">
            {tab === "asked"
              ? t("askedMeta", { date: asked, answers })
              : t("askedByMeta", { author: q.author, answers })}
          </span>
        </div>
      </div>
      {a ? (
        <div className="ms-9.5 flex flex-col gap-1.5 rounded-[12px] bg-page px-3.5 py-3 max-md:ms-0 max-md:rounded-[18px]">
          <span className="flex flex-wrap items-center gap-2">
            <b className="text-[13px]">{tab === "answered" ? t("you") : a.author}</b>
            {a.badge && (
              <span
                className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", badgeTint[a.badge])}
              >
                {te(`badges.${a.badge}`)}
              </span>
            )}
          </span>
          <p dir="auto" className="text-[13.5px] leading-normal text-text-body">
            {a.text}
          </p>
          <span className="text-xs text-text-label tabular-nums">
            {t("helpful", { count: a.likes, n: n(a.likes) })}
          </span>
        </div>
      ) : (
        <span className="ms-9.5 text-[13px] text-text-label max-md:ms-0">{t("noAnswer")}</span>
      )}
      <Link
        href={href}
        className="self-start text-[13px] font-bold text-brand-text hover:text-brand-deep"
      >
        {tab === "answered"
          ? t("seeOthers")
          : q.answerCount > 1
            ? t("seeAll", { n: n(q.answerCount) })
            : t("open")}
      </Link>
    </motion.article>
  );
}
