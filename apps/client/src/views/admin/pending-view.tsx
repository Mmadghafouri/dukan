"use client";

import { Check, CircleCheck, GitMerge } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import {
  fieldsOf,
  type PendingProduct,
  useAdminMutation,
  useAdminPending,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Label } from "@/ui/label";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";
import { CatalogSections, PageHead, panel, th, useN } from "./admin-parts";

const REASONS = ["duplicate", "missing", "category", "notAllowed"] as const;

function useWhen() {
  const locale = useLocale() as Locale;
  return (iso: string) =>
    formatDate(iso, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Products sellers added: compare with likely duplicates, merge, approve or reject (A2/M-Admin-Review). */
export function PendingView() {
  const t = useTranslations("Admin");
  const n = useN();
  const when = useWhen();
  const { data } = useAdminPending();
  const [picked, setPicked] = useState<string | null>(null);
  const current = data?.find((p) => p.slug === picked) ?? data?.[0];

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("catalog.pending")}
        sub={t("pending.sub")}
        note={data && t("pending.waiting", { n: n(data.length) })}
      />
      <CatalogSections />
      {!data ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<CircleCheck strokeWidth={1.6} />}
          title={t("pending.emptyTitle")}
          text={t("pending.emptyText")}
          action={null}
        />
      ) : (
        <>
          <div className="flex flex-col gap-4 max-md:hidden">
            <div>
              <Chip pressed count={n(data.length)}>
                {t("productStatus.pending")}
              </Chip>
            </div>
            <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-2">
              {data.map((p) => {
                const on = p.slug === current?.slug;
                return (
                  <button
                    key={p.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked(p.slug)}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-[14px] bg-surface p-3 text-start transition-colors",
                      on
                        ? "border-2 border-ink"
                        : "m-px border border-line-card hover:border-line-strong",
                    )}
                  >
                    <LineImage line={{ image: p.images[0] }} className="size-12 rounded-[10px]" />
                    <span className="min-w-0 flex-1">
                      <b className="line-clamp-2 text-[13.5px] leading-[1.3]">{p.title}</b>
                      <span className="block text-xs text-text-label">
                        {p.seller} · {when(p.submittedAt)}
                      </span>
                      <DupPill product={p} className="mt-1.5" />
                    </span>
                  </button>
                );
              })}
            </div>
            {current && <Submission key={current.slug} product={current} />}
          </div>

          <div className="flex flex-col gap-3 md:hidden">
            {data.map((p) => (
              <Submission key={p.slug} product={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function DupPill({ product, className }: { product: PendingProduct; className?: string }) {
  const t = useTranslations("Admin");
  const n = useN();
  const count = product.duplicates.length;
  return count ? (
    <StatusPill status="pending" className={className}>
      {t("pending.likely", { count, n: n(count) })}
    </StatusPill>
  ) : (
    <StatusPill tone="green" className={className}>
      {t("pending.noDuplicates")}
    </StatusPill>
  );
}

/** One submission: what it is, its likely duplicates side by side, and the three actions. */
function Submission({ product: p }: { product: PendingProduct }) {
  const t = useTranslations("Admin");
  const when = useWhen();
  const [dup, setDup] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const match = p.duplicates[dup];
  const approve = useAdminMutation(() =>
    api.POST("/api/admin/products/pending/{slug}/approve", { params: { path: { slug: p.slug } } }),
  );
  const merge = useAdminMutation((into: string) =>
    api.POST("/api/admin/products/pending/{slug}/merge", {
      params: { path: { slug: p.slug } },
      body: { into },
    }),
  );
  const busy = approve.isPending || merge.isPending;
  const done = (key: string) => () => notify.success(t(key, { name: p.title }));
  const failed = () => notify.error(t("saveFailed"));

  return (
    <article className="flex flex-col gap-4 max-md:gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4">
      <section className={cn(panel, "flex items-start gap-4 p-5 max-md:rounded-none max-md:p-0")}>
        <LineImage
          line={{ image: p.images[0] }}
          className="size-24 rounded-[14px] max-md:size-15"
        />
        <div className="min-w-0 flex-1">
          <span className="text-xs text-text-label">
            {p.brand} · {p.category}
          </span>
          <h2 className="text-xl font-extrabold tracking-tight max-md:text-[15px] max-md:font-bold">
            {p.title}
          </h2>
          <p className="text-[13.5px] text-text-support max-md:text-[12.5px] max-md:text-text-label">
            {t.rich("pending.addedBy", {
              seller: p.seller,
              when: when(p.submittedAt),
              b: (c) => <b className="text-ink max-md:font-normal max-md:text-text-label">{c}</b>,
            })}
          </p>
        </div>
      </section>

      {match ? (
        <section
          className={cn(
            panel,
            "flex flex-col gap-4 p-5 max-md:gap-2 max-md:rounded-[16px] max-md:bg-page max-md:p-3",
          )}
        >
          <div className="max-md:hidden">
            <h2 className="text-lg font-bold">{t("pending.looksLike")}</h2>
            <span className="text-[12.5px] text-text-label">{t("pending.looksLikeLine")}</span>
          </div>
          <b className="text-[13.5px] md:hidden">
            {t("pending.looksLikeName", { name: match.title })}
          </b>
          {p.duplicates.length > 1 && (
            <div className="flex flex-wrap gap-2" aria-label={t("pending.matches")}>
              {p.duplicates.map((d, i) => (
                <button
                  key={d.slug}
                  type="button"
                  aria-pressed={i === dup}
                  onClick={() => setDup(i)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl bg-surface p-3 text-start",
                    i === dup ? "border-2 border-ink" : "m-px border border-line-card",
                  )}
                >
                  <LineImage line={d} className="size-10 rounded-[10px]" />
                  <b className="max-w-56 text-[13px] leading-[1.3]">{d.title}</b>
                </button>
              ))}
            </div>
          )}
          <div className="overflow-hidden rounded-xl border border-line-card max-md:border-0">
            <table className="w-full table-fixed text-[13.5px] max-md:text-[12px]">
              <thead className="bg-page max-md:hidden">
                <tr>
                  <th scope="col" className={cn(th, "w-[22%]")}>
                    <span className="sr-only">{t("pending.detail")}</span>
                  </th>
                  <th scope="col" className={th}>
                    {t("pending.addedByCol", { seller: p.seller })}
                  </th>
                  <th scope="col" className={th}>
                    {t("pending.inCatalog")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {match.comparison.map((r) => (
                  <tr key={r.label} className="border-b border-line-divider last:border-0">
                    <th
                      scope="row"
                      className="px-4 py-3 text-start align-top font-normal text-text-label max-md:px-1 max-md:py-1.5"
                    >
                      {r.label}
                      {r.differs && (
                        <StatusPill
                          tone="grey"
                          className="ms-1.5 h-5 px-2 text-[11px] max-md:hidden"
                        >
                          {t("pending.differs")}
                        </StatusPill>
                      )}
                    </th>
                    {[r.pending, r.existing].map((v, i) => (
                      <td
                        key={i}
                        className={cn(
                          "px-4 py-3 align-top break-words max-md:px-1 max-md:py-1.5",
                          r.differs ? "font-semibold text-ink" : "text-text-support",
                        )}
                      >
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[12.5px] text-text-label max-md:hidden">{t("pending.differsNote")}</p>
        </section>
      ) : (
        <section
          className={cn(
            panel,
            "flex items-center gap-3 p-5 max-md:rounded-[16px] max-md:bg-success-tint max-md:p-3",
          )}
        >
          <span className="flex size-10 flex-none items-center justify-center rounded-md bg-success-tint text-success-text max-md:hidden">
            <Check className="size-5" strokeWidth={2} aria-hidden />
          </span>
          <p className="text-[13.5px] max-md:font-semibold max-md:text-success-text">
            <b>{t("pending.noDupTitle")}</b>{" "}
            <span className="max-md:hidden">{t("pending.noDupText")}</span>
          </p>
        </section>
      )}

      <section className={cn(panel, "flex flex-col gap-3 p-5 max-md:rounded-none max-md:p-0")}>
        {match && (
          <p className="text-[13.5px] text-text-support max-md:hidden">
            {t.rich("pending.mergeNote", {
              seller: p.seller,
              title: match.title,
              b: (c) => <b className="text-ink">{c}</b>,
            })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:grid-cols-2">
          {match && (
            <Button
              size="44"
              variant="red"
              disabled={busy}
              className="max-md:col-span-2 max-md:h-12 max-md:bg-ink"
              onClick={() =>
                merge.mutate(match.slug, { onSuccess: done("pending.merged"), onError: failed })
              }
            >
              <GitMerge className="size-4.5" strokeWidth={1.8} aria-hidden />
              {t("pending.merge")}
            </Button>
          )}
          <Button
            size="44"
            variant={match ? "white" : "red"}
            disabled={busy}
            className="max-md:h-12 max-md:border-0 max-md:bg-soft max-md:text-ink"
            onClick={() =>
              approve.mutate(undefined, { onSuccess: done("pending.approved"), onError: failed })
            }
          >
            {!match && <Check className="size-4.5" strokeWidth={2} aria-hidden />}
            {t(match ? "pending.approveNew" : "pending.approve")}
          </Button>
          <Button
            size="44"
            variant="white"
            aria-expanded={rejecting}
            className="text-error-text max-md:h-12 max-md:border-0 max-md:bg-soft md:ms-auto"
            onClick={() => setRejecting((r) => !r)}
          >
            {t("pending.rejectOpen")}
          </Button>
        </div>
        <AnimatePresence initial={false}>
          {rejecting && (
            <RejectBox product={p} hasDuplicate={!!match} onClose={() => setRejecting(false)} />
          )}
        </AnimatePresence>
      </section>
    </article>
  );
}

function RejectBox({
  product: p,
  hasDuplicate,
  onClose,
}: {
  product: PendingProduct;
  hasDuplicate: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Admin");
  const [reason, setReason] = useState<(typeof REASONS)[number]>(
    hasDuplicate ? "duplicate" : "missing",
  );
  const [message, setMessage] = useState(() => t(`pending.reasons.${reason}.text`));
  const reject = useAdminMutation((text: string) =>
    api.POST("/api/admin/products/pending/{slug}/reject", {
      params: { path: { slug: p.slug } },
      body: { reason: text },
    }),
  );
  const error = fieldsOf(reject.error).reason;
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        role="group"
        aria-label={t("pending.rejectTitle", { name: p.title })}
        className="flex flex-col gap-3 rounded-md border border-error-border bg-error-confirm p-4 max-md:rounded-[16px] max-md:border-0 max-md:bg-page"
      >
        <b className="text-[14px] text-error-text max-md:text-ink">
          <span className="max-md:hidden">{t("pending.rejectTitle", { name: p.title })}</span>
          <span className="md:hidden">{t("pending.why")}</span>
        </b>
        <div className="flex flex-wrap gap-2" aria-label={t("pending.reason")}>
          {REASONS.map((r) => (
            <Chip
              key={r}
              pressed={reason === r}
              onClick={() => {
                setReason(r);
                setMessage(t(`pending.reasons.${r}.text`));
              }}
            >
              {t(`pending.reasons.${r}.label`)}
            </Chip>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`reject-${p.slug}`}>{t("pending.message", { seller: p.seller })}</Label>
          <Textarea
            id={`reject-${p.slug}`}
            value={message}
            aria-invalid={!!error}
            onChange={(e) => setMessage(e.target.value)}
          />
          {error && <span className="text-[13px] text-error-text">{error}</span>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
          <Button
            size="44"
            disabled={reject.isPending}
            onClick={() =>
              reject.mutate(message.trim(), {
                onSuccess: () => notify.success(t("pending.rejected", { name: p.title })),
                onError: (e) => !fieldsOf(e).reason && notify.error(t("saveFailed")),
              })
            }
          >
            {t("pending.reject")}
          </Button>
          <Button size="44" variant="white" onClick={onClose}>
            {t("pending.keep")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
