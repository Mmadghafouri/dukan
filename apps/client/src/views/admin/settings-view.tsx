"use client";

import { Check, Clock } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatDate, formatPrice, parseNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminSettings,
  fieldsOf,
  useAdminMutation,
  useAdminSettings,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Switch } from "@/ui/switch";
import { notify } from "@/ui/toaster";
import { PageHead, panel, useN } from "./admin-parts";

type Values = AdminSettings["settings"];
type Change = AdminSettings["history"][number];
const INTERVALS = [5, 10, 30, 60];

// What the form holds: numbers as typed, money in dollars
type Draft = { auto: boolean; seconds: number; rate: string; fee: string; free: string };

const toDraft = (s: Values): Draft => ({
  auto: s.autoProcessing,
  seconds: s.autoProcessingSeconds,
  rate: String(s.commissionPercent),
  fee: (s.shippingFeeCents / 100).toFixed(2),
  free: (s.freeShippingFromCents / 100).toFixed(2),
});
const cents = (dollars: string) => Math.round((parseNumber(dollars) ?? 0) * 100);

/** The changes the draft makes, as the PATCH body. */
function changes(saved: Values, d: Draft) {
  const next: Partial<Values> = {
    autoProcessing: d.auto,
    autoProcessingSeconds: d.seconds,
    commissionPercent: parseNumber(d.rate) ?? NaN,
    shippingFeeCents: cents(d.fee),
    freeShippingFromCents: cents(d.free),
  };
  return Object.fromEntries(
    Object.entries(next).filter(([k, v]) => v !== saved[k as keyof Values]),
  ) as Partial<Values>;
}

/** Auto-processing, commission and shipping, with a Save bar and history (A2/M-Admin-Settings). */
export function SettingsView() {
  const { data } = useAdminSettings();
  if (!data) {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        <Skeleton className="h-10 w-48" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-48 rounded-2xl max-md:rounded-3xl" />
        ))}
      </div>
    );
  }
  // Keyed on the saved values, so a save starts a fresh draft from what the server keeps
  return <Form key={JSON.stringify(data.settings)} data={data} />;
}

function Form({ data }: { data: AdminSettings }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const [draft, setDraft] = useState(() => toDraft(data.settings));
  const [justSaved, setJustSaved] = useState(false);
  const edit = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setJustSaved(false);
  };
  const body = changes(data.settings, draft);
  const dirty = Object.keys(body).length > 0;
  const save = useAdminMutation((b: Partial<Values>) =>
    api.PATCH("/api/admin/settings", { body: b }),
  );
  const errors = fieldsOf(save.error);
  const money = (c: number) => formatPrice(c, locale);

  // Checked here too, so the examples never show a number the server would refuse
  const rate = parseNumber(draft.rate);
  const local: Record<string, string> = {};
  if (rate === undefined || rate < 0 || rate > 30)
    local.commissionPercent = t("settings.rateLimit");
  const problems = { ...local, ...errors };

  const submit = () => {
    if (Object.keys(local).length) return;
    save.mutate(body, {
      onSuccess: () => {
        setJustSaved(true);
        notify.success(t("settings.saved"));
      },
      onError: () => notify.error(t("saveFailed")),
    });
  };
  const fee = cents(draft.fee);
  const free = cents(draft.free);
  const shipping = (itemsCents: number) =>
    itemsCents >= free ? t("settings.nothing") : money(fee);
  const intervals = INTERVALS.includes(draft.seconds) ? INTERVALS : [...INTERVALS, draft.seconds];

  return (
    <div className="flex flex-col gap-5 max-md:gap-3 max-md:pb-20">
      <PageHead title={t("pages.settings")} sub={t("settings.sub")} note={t("settings.note")} />

      <section className={cn(panel, "flex flex-col gap-4 p-5 max-md:p-4")}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold max-md:text-base">{t("settings.auto")}</h2>
            <p className="text-[13px] text-text-label">
              <span className="max-md:hidden">{t("settings.autoLine")}</span>
              <span className="md:hidden">{t("settings.autoShort")}</span>
            </p>
          </div>
          <Switch
            aria-label={t("settings.auto")}
            checked={draft.auto}
            onCheckedChange={(auto) => edit({ auto })}
          />
        </div>
        <AnimatePresence initial={false}>
          {draft.auto && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[13.5px] font-semibold">{t("settings.every")}</span>
                <Segmented
                  aria-label={t("settings.every")}
                  value={String(draft.seconds)}
                  onValueChange={(v) => edit({ seconds: Number(v) })}
                  className="w-72 max-md:w-full"
                  options={intervals.map((s) => ({
                    value: String(s),
                    label: t("seconds", { n: n(s) }),
                  }))}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="grid grid-cols-2 gap-3 max-md:gap-2">
          <div className="rounded-xl border border-line-card p-4 max-md:rounded-[16px] max-md:border-0 max-md:bg-success-tint max-md:p-3">
            <b className="text-[13.5px] max-md:text-success-text">{t("settings.movesOwn")}</b>
            <ul className="mt-1.5 text-[13px] leading-relaxed text-text-support">
              {(
                [
                  "packages",
                  "sellerRequests",
                  "adminRequests",
                  "products",
                  "returns",
                  "withdrawals",
                ] as const
              ).map((k) => (
                <li key={k}>{t(`settings.own.${k}`)}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-line-card p-4 max-md:rounded-[16px] max-md:border-0 max-md:bg-page max-md:p-3">
            <b className="text-[13.5px]">{t("settings.waits")}</b>
            <ul className="mt-1.5 text-[13px] leading-relaxed text-text-support">
              <li>{t("settings.categoryRequests")}</li>
            </ul>
          </div>
        </div>
        <p className="flex flex-wrap items-center gap-3 rounded-xl bg-page px-4 py-3 text-[13px] text-text-label max-md:bg-transparent max-md:p-0">
          {t("settings.usersSee")}
          <StatusPill
            tone={draft.auto ? "navy" : "amber"}
            className="h-auto min-h-6 min-w-0 shrink gap-1.5 py-1 whitespace-normal"
          >
            <Clock className="size-3.5" strokeWidth={2} aria-hidden />
            {draft.auto
              ? t("settings.autoNote", { n: n(draft.seconds) })
              : t("settings.waitingNote")}
          </StatusPill>
        </p>
      </section>

      <section className={cn(panel, "flex flex-col gap-3 p-5 max-md:p-4")}>
        <div>
          <h2 className="text-lg font-bold max-md:text-base">{t("settings.commission")}</h2>
          <p className="text-[13px] text-text-label max-md:hidden">
            {t("settings.commissionLine")}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-4 max-md:flex-col max-md:items-stretch max-md:gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rate">{t("settings.rate")}</Label>
            <span className="relative w-40 max-md:w-full">
              <Input
                id="rate"
                inputMode="decimal"
                value={draft.rate}
                aria-invalid={!!problems.commissionPercent}
                onChange={(e) => edit({ rate: e.target.value })}
                className="pe-9 tabular-nums"
              />
              <span className="absolute inset-y-0 end-3.5 flex items-center text-text-label">
                %
              </span>
            </span>
          </div>
          <p className="pb-3 text-[13.5px] text-text-support max-md:pb-0">
            {t.rich("settings.rateExample", {
              gets: money(Math.round((100 - (rate ?? 0)) * 100)),
              keeps: money(Math.round((rate ?? 0) * 100)),
              b: (c) => <b className="text-ink tabular-nums">{c}</b>,
            })}
          </p>
        </div>
        {problems.commissionPercent && (
          <p role="alert" className="text-[13px] text-error-text">
            {problems.commissionPercent}
          </p>
        )}
      </section>

      <section className={cn(panel, "flex flex-col gap-3 p-5 max-md:p-4")}>
        <div>
          <h2 className="text-lg font-bold max-md:text-base">{t("settings.shipping")}</h2>
          <p className="text-[13px] text-text-label max-md:hidden">{t("settings.shippingLine")}</p>
        </div>
        <div className="grid grid-cols-2 gap-4 max-md:gap-2.5">
          {(
            [
              ["fee", "shippingFeeCents", t("settings.fee")],
              ["free", "freeShippingFromCents", t("settings.freeFrom")],
            ] as const
          ).map(([key, field, label]) => (
            <div key={key} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={key}>{label}</Label>
              <span className="relative">
                <span className="absolute inset-y-0 start-3.5 flex items-center text-text-label">
                  $
                </span>
                <Input
                  id={key}
                  inputMode="decimal"
                  value={draft[key]}
                  aria-invalid={!!problems[field]}
                  onChange={(e) => edit({ [key]: e.target.value })}
                  className="ps-7 tabular-nums"
                />
              </span>
              {problems[field] && (
                <span role="alert" className="text-[13px] text-error-text">
                  {problems[field]}
                </span>
              )}
            </div>
          ))}
        </div>
        <p className="text-[13.5px] text-text-support">
          {t.rich("settings.shippingExample", {
            small: money(3900),
            big: money(6000),
            pays1: shipping(3900),
            pays2: shipping(6000),
            b: (c) => <b className="text-ink tabular-nums">{c}</b>,
          })}
        </p>
      </section>

      <SaveBar
        dirty={dirty}
        justSaved={justSaved}
        saving={save.isPending}
        onDiscard={() => {
          setDraft(toDraft(data.settings));
          save.reset();
        }}
        onSave={submit}
      />

      <History history={data.history} locale={locale} />
    </div>
  );
}

function SaveBar({
  dirty,
  justSaved,
  saving,
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  justSaved: boolean;
  saving: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const t = useTranslations("Admin");
  const state = dirty ? (
    <span className="flex items-center gap-2 text-amber-text">
      <span aria-hidden className="size-2 rounded-full bg-amber" />
      {t("settings.unsaved")}
    </span>
  ) : justSaved ? (
    <span className="flex items-center gap-2 font-semibold text-success-text">
      <Check className="size-4" strokeWidth={2.2} aria-hidden />
      {t("settings.saved")}
    </span>
  ) : (
    <span className="text-text-label">{t("settings.allSaved")}</span>
  );
  const buttons = (
    <>
      <Button variant="white" size="44" disabled={!dirty || saving} onClick={onDiscard}>
        {t("discard")}
      </Button>
      <Button size="44" disabled={!dirty || saving} onClick={onSave}>
        {t("settings.save")}
      </Button>
    </>
  );
  return (
    <>
      <section
        className={cn(
          panel,
          "flex items-center justify-between gap-4 px-5 py-4 text-[13.5px] max-md:hidden",
        )}
        aria-live="polite"
      >
        {state}
        <div className="flex gap-2">{buttons}</div>
      </section>
      {/* Mobile: a bar over the dock while there is something to save */}
      <AnimatePresence>
        {dirty && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-30 flex items-center gap-2 rounded-3xl bg-surface p-2.5 ps-4 shadow-[0_8px_24px_rgb(15_17_21/0.12)] md:hidden"
          >
            <span className="flex-1 text-[13.5px] font-semibold">{t("settings.unsaved")}</span>
            {buttons}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function History({ history, locale }: { history: Change[]; locale: Locale }) {
  const t = useTranslations("Admin");
  const n = useN();
  const value = (c: Change, v: number | boolean) => {
    if (typeof v === "boolean") return t(v ? "settings.on" : "settings.off");
    if (c.field === "autoProcessingSeconds") return t("seconds", { n: n(v) });
    if (c.field === "commissionPercent") return t("percent", { n: n(v) });
    return formatPrice(v, locale);
  };
  return (
    <section className={cn(panel, "flex flex-col p-5 max-md:p-4")}>
      <h2 className="mb-2 text-lg font-bold max-md:text-base">{t("settings.history")}</h2>
      {history.length === 0 ? (
        <p className="border-t border-line-divider pt-3 text-[13.5px] text-text-label">
          {t("settings.noHistory")}
        </p>
      ) : (
        history.map((c, i) => (
          <div key={i} className="border-t border-line-divider py-2.5 text-[13.5px]">
            <span className="block font-medium max-md:font-bold">
              {t("settings.changed", {
                field: t(`settings.fields.${c.field}`),
                from: value(c, c.from),
                to: value(c, c.to),
              })}
            </span>
            <span className="text-xs text-text-label tabular-nums">
              {formatDate(c.at, locale, {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              · {c.by}
            </span>
          </div>
        ))
      )}
    </section>
  );
}
