"use client";

import { Check, MessagesSquare } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useSignInFirst } from "@/modules/auth/use-sign-in-first";
import {
  type Answer,
  type Question,
  type Reply,
  useAnswer,
  useAsk,
  useQuestions,
} from "@/modules/questions/use-questions";
import { useTranslate } from "@/modules/translations/use-translate";
import { VoteButtons, voteClass } from "@/modules/votes/vote-buttons";
import { Button } from "@/ui/button";
import { ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { Textarea } from "@/ui/textarea";

const MIN_QUESTION = 10;
const open = { duration: 0.22, ease: "easeOut" } as const;
const badgeTone = {
  seller: "bg-brand-tint text-brand-deep",
  store: "bg-navy-tint text-navy-text",
  verified_buyer: "bg-success-tint text-success-text",
};
const message = (err: unknown) =>
  (err as { error?: { message?: string } } | undefined)?.error?.message;

/** Questions and answers on the product page (A v2 · Product page, M-Product). */
export function Questions({ slug }: { slug: string }) {
  const t = useTranslations("Engage");
  const { data, isPending, fetchNextPage, hasNextPage, isFetchingNextPage } = useQuestions(slug);
  const questions = data?.pages.flatMap((p) => p.questions) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <section
      id="questions"
      aria-labelledby="questions-title"
      className="flex scroll-mt-20 flex-col gap-4 rounded-3xl bg-surface p-4 max-md:gap-3 md:scroll-mt-16 md:rounded-[16px] md:border md:border-line-card md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 id="questions-title" className="text-base font-extrabold md:text-lg">
          {t("questions")}
        </h2>
        <span className="text-[12.5px] text-text-label tabular-nums md:hidden">
          <Count value={total} />
        </span>
        <AskForm slug={slug} className="max-md:hidden md:max-w-115 md:flex-[0_1_28.75rem]" />
      </div>

      {isPending ? (
        <>
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </>
      ) : questions.length === 0 ? (
        <div className="flex flex-col items-center gap-2 border-t border-line-divider pt-4 text-center">
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-soft text-text-support">
            <MessagesSquare className="size-5.5" strokeWidth={1.8} aria-hidden />
          </span>
          <b className="text-[15px]">{t("noQuestions")}</b>
          <span className="text-[13px] text-text-label">{t("noQuestionsText")}</span>
        </div>
      ) : (
        <AnimatePresence initial={false} mode="popLayout">
          {questions.map((q) => (
            <QuestionItem key={q.id} slug={slug} question={q} />
          ))}
        </AnimatePresence>
      )}

      {hasNextPage && (
        <Button
          variant="soft"
          size="44"
          aria-busy={isFetchingNextPage}
          onClick={() => fetchNextPage()}
        >
          {t("moreQuestions")}
        </Button>
      )}
      <AskForm slug={slug} mobile className="md:hidden" />
    </section>
  );
}

/** Desktop: a field and Ask beside the title. Mobile: Ask a question opens a text box below. */
function AskForm({
  slug,
  mobile,
  className,
}: {
  slug: string;
  mobile?: boolean;
  className?: string;
}) {
  const t = useTranslations("Engage");
  const signedIn = useSignInFirst();
  const ask = useAsk(slug);
  const [text, setText] = useState("");
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function send() {
    if (!signedIn()) return;
    if (text.trim().length < MIN_QUESTION)
      return setProblem(t("needQuestion", { n: MIN_QUESTION }));
    if (ask.isPending) return;
    setProblem(null);
    ask.mutate(text.trim(), {
      onSuccess: () => {
        setText("");
        setShown(false);
        setSent(true);
      },
      onError: (err) => setProblem(message(err) ?? t("failed")),
    });
  }

  const done = sent && (
    <span
      role="status"
      className="flex items-center gap-2 text-[13px] font-semibold text-success-text"
    >
      <Check className="size-4 flex-none" strokeWidth={2.4} aria-hidden />
      {t("questionSent")}
    </span>
  );

  if (!mobile) {
    return (
      <div className={cn("flex flex-col gap-2", className)}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <Input
            aria-label={t("yourQuestion")}
            value={text}
            maxLength={500}
            aria-invalid={!!problem}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("askPlaceholder")}
            className="h-10.5 text-[13.5px]"
          />
          <Button
            type="submit"
            variant="ink"
            aria-busy={ask.isPending}
            className="h-10.5 rounded-sm px-4 text-[13.5px]"
          >
            {t("ask")}
          </Button>
        </form>
        <ProblemsBox problems={problem ? [problem] : []} />
        {done}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <AnimatePresence initial={false}>
        {shown && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={open}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2 pb-1">
              <label className="flex flex-col gap-1 rounded-lg border border-line-control px-3.5 py-2.5 focus-within:border-ink">
                <span className="text-[11.5px] text-text-label">{t("yourQuestion")}</span>
                <textarea
                  rows={2}
                  value={text}
                  maxLength={500}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t("askHint")}
                  className="resize-none bg-transparent text-[15px] text-ink outline-none placeholder:text-text-label"
                />
              </label>
              <ProblemsBox problems={problem ? [problem] : []} />
              <Button size="44" onClick={send} aria-busy={ask.isPending}>
                {t("sendQuestion")}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {done}
      <Button
        variant="ink"
        size="44"
        aria-expanded={shown}
        onClick={() => signedIn() && setShown(!shown)}
      >
        {t("askQuestion")}
      </Button>
    </div>
  );
}

function QuestionItem({ slug, question }: { slug: string; question: Question }) {
  const t = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const signedIn = useSignInFirst();
  const [all, setAll] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [first, ...rest] = question.answers;
  const shown = all ? question.answers : first ? [first] : [];
  const { translated, control } = useTranslate("question", question.id, question.lang);

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="flex flex-col gap-2.5 border-t border-line-divider pt-4 max-md:gap-2 max-md:pt-3"
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden
          className="flex size-7 flex-none items-center justify-center rounded-[8px] bg-brand-tint text-[13px] font-extrabold text-brand max-md:rounded-[9px] max-md:bg-ink max-md:text-xs max-md:text-surface"
        >
          {t("q")}
        </span>
        <div className="min-w-0 flex-1">
          <b
            dir="auto"
            className="block text-[14.5px] leading-snug font-semibold wrap-anywhere max-md:text-sm max-md:font-bold"
          >
            {translated?.text ?? question.text}
          </b>
          <span className="text-xs text-text-label max-md:text-[12.5px]">
            {question.author} ·{" "}
            {t("answers", {
              count: question.answerCount,
              n: formatNumber(question.answerCount, locale),
            })}
          </span>
          {control}
        </div>
        <div className="flex flex-none items-center gap-1">
          <VoteButtons
            kind="question"
            id={question.id}
            initial={{
              likes: question.likes,
              dislikes: question.dislikes,
              myVote: question.myVote,
            }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 ps-9.5">
        <AnimatePresence initial={false}>
          {shown.map((answer) => (
            <motion.div
              key={answer.id}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={open}
              className="overflow-hidden"
            >
              <AnswerBox slug={slug} questionId={question.id} answer={answer} />
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="flex flex-wrap items-center gap-x-3">
          {rest.length > 0 && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll(!all)}
              className="h-8 cursor-pointer text-[13px] font-bold text-text-support hover:text-ink max-md:h-11"
            >
              {all
                ? t("fewerAnswers")
                : t("allAnswers", {
                    count: question.answerCount,
                    n: formatNumber(question.answerCount, locale),
                  })}
            </button>
          )}
          {!answering && (
            <button
              type="button"
              onClick={() => signedIn() && setAnswering(true)}
              className="h-8 cursor-pointer text-[13px] font-bold text-brand hover:text-brand-deep max-md:h-11"
            >
              {t("answer")}
            </button>
          )}
        </div>
        <AnimatePresence initial={false}>
          {answering && (
            <PostBox
              key="answer"
              slug={slug}
              questionId={question.id}
              label={t("yourAnswer")}
              onClose={() => setAnswering(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}

function AnswerBox({
  slug,
  questionId,
  answer,
}: {
  slug: string;
  questionId: string;
  answer: Answer;
}) {
  const t = useTranslations("Engage");
  const signedIn = useSignInFirst();
  const [replying, setReplying] = useState(false);
  return (
    <div className="flex flex-col gap-1.5 rounded-md bg-page px-3.5 py-3 max-md:rounded-lg max-md:p-3">
      <Post post={answer} />
      <div className="flex flex-wrap items-center gap-2 max-md:gap-1">
        <VoteButtons
          kind="answer"
          id={answer.id}
          initial={{ likes: answer.likes, dislikes: answer.dislikes, myVote: answer.myVote }}
        />
        <button
          type="button"
          onClick={() => signedIn() && setReplying(!replying)}
          aria-expanded={replying}
          className={cn(
            voteClass,
            "border-0 bg-transparent font-semibold text-brand max-md:ms-auto",
          )}
        >
          {t("reply")}
        </button>
      </div>
      {answer.replies.length > 0 && (
        <ul className="flex flex-col gap-2 border-s-2 border-line-control ps-3">
          {answer.replies.map((reply) => (
            <li key={reply.id} className="flex flex-col gap-1">
              <Post post={reply} />
              <div className="flex gap-2 max-md:gap-1">
                <VoteButtons
                  kind="answer"
                  id={reply.id}
                  initial={{ likes: reply.likes, dislikes: reply.dislikes, myVote: reply.myVote }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <AnimatePresence initial={false}>
        {replying && (
          <PostBox
            key="reply"
            slug={slug}
            questionId={questionId}
            parent={answer.id}
            label={t("yourReply")}
            onClose={() => setReplying(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Post({ post }: { post: Reply }) {
  const t = useTranslations("Engage");
  const { translated, control } = useTranslate("answer", post.id, post.lang);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px] max-md:text-[12.5px]">{post.author}</b>
        {post.badge && (
          <span
            className={cn(
              "rounded-full px-2 py-0.75 text-[11.5px] font-bold",
              badgeTone[post.badge],
            )}
          >
            {t(`badges.${post.badge}`)}
          </span>
        )}
      </div>
      <p
        dir="auto"
        className="text-[13.5px] leading-normal wrap-anywhere whitespace-pre-line text-text-body"
      >
        {translated?.text ?? post.text}
      </p>
      {control}
    </>
  );
}

/** The inline box to answer a question or reply to an answer. */
function PostBox({
  slug,
  questionId,
  parent,
  label,
  onClose,
}: {
  slug: string;
  questionId: string;
  parent?: string;
  label: string;
  onClose: () => void;
}) {
  const t = useTranslations("Engage");
  const post = useAnswer(slug);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function send() {
    if (!text.trim()) return setProblem(t("needAnswer"));
    if (post.isPending) return;
    post.mutate(
      { id: questionId, text: text.trim(), parent },
      { onSuccess: onClose, onError: (err) => setProblem(message(err) ?? t("failed")) },
    );
  }

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={open}
      className="overflow-hidden"
    >
      <div className="flex flex-col gap-2 pt-1">
        <Textarea
          aria-label={label}
          rows={2}
          value={text}
          maxLength={1000}
          aria-invalid={!!problem}
          onChange={(e) => setText(e.target.value)}
          placeholder={label}
          autoFocus
        />
        <ProblemsBox problems={problem ? [problem] : []} />
        <div className="grid grid-cols-2 gap-2 md:flex">
          <Button variant="ink" size="44" onClick={send} aria-busy={post.isPending}>
            {t("post")}
          </Button>
          <Button variant="white" size="44" onClick={onClose} className="max-md:bg-soft">
            {t("cancel")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
