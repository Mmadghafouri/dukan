"use client";

import { CircleCheck, EyeOff, Flag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminModeration,
  useAdminModeration,
  useAdminMutation,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";
import { Stars } from "@/views/product/reviews";
import { PageHead, panel, useN } from "./admin-parts";

type Report = AdminModeration["reports"][number];
type Hidden = AdminModeration["hidden"][number];
type Kind = Report["kind"];
type Action = "hide_warn" | "hide" | "keep" | "restore";
const KINDS = ["all", "review", "question"] as const;

function KindPill({ kind }: { kind: Kind }) {
  const t = useTranslations("Admin");
  return kind === "review" ? (
    <span className="inline-flex h-6 items-center rounded-full bg-ink px-2.5 text-xs font-bold text-surface max-md:text-[11.5px]">
      {t("moderation.kinds.review")}
    </span>
  ) : (
    <StatusPill tone="navy">{t("moderation.kinds.question")}</StatusPill>
  );
}

function useAct(kind: Kind, id: string) {
  return useAdminMutation((action: Action) =>
    api.POST("/api/admin/moderation/{kind}/{id}/{action}", {
      params: { path: { kind, id, action } },
    }),
  );
}

/** Reported reviews and questions with Hide and warn, Hide and Keep; recently hidden ones. */
export function ModerationView() {
  const t = useTranslations("Admin");
  const n = useN();
  const { data } = useAdminModeration();
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const reports = data?.reports.filter((r) => kind === "all" || r.kind === kind);

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("pages.moderation")}
        sub={t("moderation.sub")}
        note={t("moderation.note")}
      />
      <div className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5">
        {KINDS.map((k) => (
          <Chip
            key={k}
            pressed={kind === k}
            count={data ? n(data.counts[k] ?? 0) : undefined}
            onClick={() => setKind(k)}
          >
            {t(`moderation.chips.${k}`)}
          </Chip>
        ))}
      </div>

      {!reports ? (
        <Skeleton className="h-80 rounded-2xl max-md:rounded-3xl" />
      ) : reports.length === 0 ? (
        <div
          className={cn(
            panel,
            "flex flex-col items-center gap-2.5 px-6 py-10 text-center max-md:px-5 max-md:py-7",
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-success-tint text-success-text">
            <CircleCheck className="size-6" strokeWidth={1.8} aria-hidden />
          </span>
          <b className="text-base">{t("moderation.allDone")}</b>
          <span className="text-[13.5px] text-text-label">{t("moderation.allDoneText")}</span>
        </div>
      ) : (
        <AnimatePresence initial={false}>
          {reports.map((r) => (
            <motion.div
              key={r.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <ReportCard report={r} />
            </motion.div>
          ))}
        </AnimatePresence>
      )}

      {data && <HiddenList hidden={data.hidden} />}
    </div>
  );
}

function ReportCard({ report: r }: { report: Report }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const act = useAct(r.kind, r.id);
  const day = (iso: string) => formatDate(iso, locale, { day: "numeric", month: "short" });
  const run = (action: Exclude<Action, "restore">) =>
    act.mutate(action, {
      onSuccess: () => notify.success(t(`moderation.done.${action}`)),
      onError: () => notify.error(t("saveFailed")),
    });
  const where = r.store
    ? t("moderation.reviewFrom", { store: r.store, day: day(r.postedAt) })
    : t(`moderation.${r.kind}On`, { day: day(r.postedAt) });

  return (
    <article className={cn(panel, "flex flex-col gap-3.5 p-5 max-md:gap-2.5 max-md:p-4")}>
      <div className="flex flex-wrap items-center gap-3 max-md:justify-between">
        <KindPill kind={r.kind} />
        <span className="min-w-50 flex-1 max-md:order-last max-md:min-w-full">
          <Link
            href={`/p/${r.product.slug}`}
            className="block text-sm font-bold hover:text-brand max-md:text-[13.5px]"
          >
            {r.product.title}
          </Link>
          <span className="text-[12.5px] text-text-label">{where}</span>
        </span>
        <StatusPill tone="red" className="gap-1.5">
          <Flag className="size-3 max-md:hidden" strokeWidth={2} aria-hidden />
          {t("moderation.reports", { count: r.reports, n: n(r.reports) })}
        </StatusPill>
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-page px-4 py-3.5 max-md:rounded-[14px] max-md:p-3">
        <span className="flex items-center gap-2 text-[13px] max-md:text-[12.5px]">
          <b>{r.author}</b>
          {r.stars !== undefined && <Stars value={r.stars} />}
        </span>
        {r.title && <b className="text-sm">{r.title}</b>}
        <span className="text-[13.5px] leading-normal break-words text-text-body">{r.text}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12.5px] font-semibold text-text-body max-md:hidden">
          {t("moderation.why")}
        </span>
        <div className="flex flex-wrap gap-2 max-md:gap-1.5">
          {r.reasons.map((x) => (
            <StatusPill key={x.reason} tone="grey" className="font-semibold">
              {t("moderation.reasonTimes", {
                reason: x.reason || t("moderation.noReason"),
                n: n(x.n),
              })}
            </StatusPill>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line-divider pt-3.5 max-md:grid max-md:grid-cols-2 max-md:border-0 max-md:pt-0">
        <Button
          size="44"
          disabled={act.isPending}
          className="h-9.5 bg-error-text px-3.5 text-[13.5px] hover:bg-error-text/90 max-md:col-span-2 max-md:h-12 max-md:bg-ink max-md:text-[14.5px]"
          onClick={() => run("hide_warn")}
        >
          {t("moderation.hideWarn")}
        </Button>
        <Button
          size="44"
          variant="white"
          disabled={act.isPending}
          className="h-9.5 px-3.5 text-[13.5px] max-md:h-12 max-md:bg-soft max-md:text-[14.5px]"
          onClick={() => run("hide")}
        >
          {t("moderation.hide")}
        </Button>
        <Button
          size="44"
          variant="white"
          disabled={act.isPending}
          className="h-9.5 px-3.5 text-[13.5px] max-md:h-12 max-md:bg-soft max-md:text-[14.5px]"
          onClick={() => run("keep")}
        >
          <span className="max-md:hidden">{t("moderation.keep")}</span>
          <span className="md:hidden">{t("moderation.keepShort")}</span>
        </Button>
        <span className="ms-auto text-[12.5px] text-text-label max-md:hidden">
          {t("moderation.reportedAt", {
            when: formatDate(r.lastReportedAt, locale, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
          })}
        </span>
      </div>
    </article>
  );
}

function HiddenList({ hidden }: { hidden: Hidden[] }) {
  const t = useTranslations("Admin");
  return (
    <section
      className={cn(panel, "flex flex-col gap-1 px-5 py-4.5 max-md:gap-0 max-md:px-4 max-md:py-2")}
    >
      <h2 className="mb-2 text-lg font-extrabold tracking-tight max-md:my-1.5 max-md:text-base">
        {t("moderation.hidden")}
      </h2>
      {hidden.length === 0 && (
        <p className="flex items-center gap-2 pb-2 text-[13.5px] text-text-label">
          <EyeOff className="size-4" strokeWidth={1.8} aria-hidden />
          {t("moderation.noHidden")}
        </p>
      )}
      {hidden.map((h) => (
        <HiddenRow key={h.id} post={h} />
      ))}
    </section>
  );
}

function HiddenRow({ post: h }: { post: Hidden }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const act = useAct(h.kind, h.id);
  return (
    <div className="flex items-center gap-3 border-t border-line-divider py-2.5 text-[13px] leading-snug max-md:min-h-15">
      <span className="min-w-0 flex-1">
        <span className="block max-md:font-bold">
          {t(`moderation.hiddenWhat.${h.kind}`, { product: h.product.title, author: h.author })}
        </span>
        <span className="text-xs text-text-label">
          {[
            h.reason,
            h.hiddenAt && formatDate(h.hiddenAt, locale, { day: "numeric", month: "short" }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <Button
        size="44"
        variant="white"
        disabled={act.isPending}
        className={cn("h-9.5 px-3.5 text-[13px]", "max-md:h-10 max-md:rounded-full max-md:bg-soft")}
        onClick={() =>
          act.mutate("restore", {
            onSuccess: () => notify.success(t("moderation.restored")),
            onError: () => notify.error(t("saveFailed")),
          })
        }
      >
        {t("moderation.restore")}
      </Button>
    </div>
  );
}
