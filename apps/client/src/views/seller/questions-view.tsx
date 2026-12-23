"use client";

import { MessageCircleQuestion } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import { useSellerMutation, useSellerQuestions, useSellerStore } from "@/modules/seller/use-seller";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";

type Tab = "waiting" | "answered";
type Question = NonNullable<ReturnType<typeof useSellerQuestions>["data"]>["questions"][number];

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";

/** Questions about the store's products, waiting or answered (A v2 · Seller questions). */
export function QuestionsView() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [tab, setTab] = useState<Tab>("waiting");
  const { data } = useSellerQuestions(tab);
  const label = (k: Tab) =>
    `${t(`questionTabs.${k}`)} · ${formatNumber(data?.counts[k] ?? 0, locale)}`;

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("pages.questions")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("questionsSub")}</p>
        </div>
        <span className="text-[12.5px] text-text-label md:hidden">{t("questionsSubShort")}</span>
      </div>
      <Segmented
        aria-label={t("questionGroups")}
        value={tab}
        onValueChange={(v) => setTab(v as Tab)}
        className="md:w-96"
        options={(["waiting", "answered"] as const).map((k) => ({ value: k, label: label(k) }))}
      />
      {!data ? (
        <Skeleton className="h-64 rounded-2xl max-md:rounded-3xl" />
      ) : data.questions.length === 0 ? (
        <EmptyState
          icon={<MessageCircleQuestion strokeWidth={1.8} />}
          title={t(tab === "waiting" ? "allAnsweredTitle" : "noAnswersYet")}
          text={t(tab === "waiting" ? "allAnsweredText" : "noAnswersText")}
          action={null}
        />
      ) : (
        <div className="flex flex-col gap-3.5 max-md:gap-3">
          <AnimatePresence initial={false}>
            {data.questions.map((q) => (
              <motion.div
                key={q.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <QuestionCard question={q} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}

/** The store's public answer, as the product page shows it, with the Seller badge. */
export function StoreAnswer({ text, note }: { text: string; note?: string }) {
  const t = useTranslations("Seller");
  const { data: store } = useSellerStore();
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-page px-3.5 py-3 text-[13.5px] leading-normal">
      <span className="flex items-center gap-2 text-[12.5px] font-bold">
        {store?.name}
        <Badge tone="navy" className="h-5 px-2">
          {t("sellerBadge")}
        </Badge>
      </span>
      <span dir="auto">{text}</span>
      {note && <span className="text-xs text-text-label">{note}</span>}
    </div>
  );
}

/** A public reply box: a textarea and a red button, checked on press. */
export function ReplyBox({
  label,
  placeholder,
  action,
  pending,
  onSend,
}: {
  label: string;
  placeholder: string;
  action: string;
  pending: boolean;
  onSend: (text: string, done: () => void) => void;
}) {
  const t = useTranslations("Seller");
  const [text, setText] = useState("");
  const [empty, setEmpty] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        aria-label={label}
        placeholder={placeholder}
        rows={3}
        maxLength={1000}
        value={text}
        aria-invalid={empty}
        onChange={(e) => (setText(e.target.value), setEmpty(false))}
      />
      {empty && (
        <span role="alert" className="text-[12.5px] font-semibold text-error-text">
          {t("writeFirst")}
        </span>
      )}
      <Button
        size="44"
        disabled={pending}
        className="self-start max-md:h-13 max-md:w-full"
        onClick={() => (text.trim() ? onSend(text.trim(), () => setText("")) : setEmpty(true))}
      >
        {action}
      </Button>
    </div>
  );
}

function QuestionCard({ question: q }: { question: Question }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const answer = useSellerMutation((text: string) =>
    api.POST("/api/questions/{id}/answers", { params: { path: { id: q.id } }, body: { text } }),
  );
  return (
    <article className={cn(card, "flex flex-col gap-3 px-5 py-4.5 max-md:p-4")}>
      <Link href={`/p/${q.product.slug}`} className="flex items-center gap-3 hover:text-brand">
        <LineImage line={q.product} className="size-10 rounded-[10px]" />
        <b className="min-w-0 text-[13.5px]">{q.product.title}</b>
      </Link>
      <div className="flex items-start gap-3">
        <span className="flex size-7 flex-none items-center justify-center rounded-lg bg-ink text-xs font-extrabold text-surface">
          {t("q")}
        </span>
        <span className="min-w-0">
          <b dir="auto" className="block text-[14.5px] leading-snug">
            {q.text}
          </b>
          <span className="text-xs text-text-label">
            {q.author} · {formatDate(q.createdAt, locale, { day: "numeric", month: "short" })}
          </span>
        </span>
      </div>
      {q.answer ? (
        <StoreAnswer
          text={q.answer.text}
          note={
            q.answer.likes
              ? t("foundHelpful", {
                  count: q.answer.likes,
                  n: formatNumber(q.answer.likes, locale),
                })
              : undefined
          }
        />
      ) : (
        <ReplyBox
          label={t("yourAnswer")}
          placeholder={t("answerPlaceholder")}
          action={t("postAnswer")}
          pending={answer.isPending}
          onSend={(text, done) =>
            answer.mutate(text, {
              onSuccess: () => (notify.success(t("answerPosted")), done()),
              onError: () => notify.error(t("saveFailed")),
            })
          }
        />
      )}
    </article>
  );
}
