"use client";

import { Info, Plus, Tag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminCode,
  fieldsOf,
  useAdminCategories,
  useAdminDiscounts,
  useAdminMutation,
  useAdminProducts,
  useAdminUsers,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Segmented } from "@/ui/segmented";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { type PillTone, StatusPill } from "@/ui/status-pill";
import { Switch } from "@/ui/switch";
import { notify } from "@/ui/toaster";
import { card, mcard, PageHead, panel, SearchPick, th, useN } from "./admin-parts";

const STATES = ["all", "active", "scheduled", "paused", "ended"] as const;
type State = AdminCode["state"];
type Scope = AdminCode["scope"]["kind"];
// Paused waits for the admin, so it takes the waiting amber
const stateTone: Record<State, PillTone> = {
  active: "green",
  scheduled: "navy",
  paused: "amber",
  ended: "grey",
};

/** Codes with their usage, cost and a pause switch, and the New code form. */
export function DiscountsView() {
  const t = useTranslations("Admin");
  const n = useN();
  const { data } = useAdminDiscounts();
  const [state, setState] = useState<(typeof STATES)[number]>("all");
  const [creating, setCreating] = useState(false);
  const codes = data?.codes.filter((c) => state === "all" || c.state === state);

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("pages.discounts")}
        sub={t("discounts.sub")}
        note={t("discounts.note")}
        action={
          <Button
            className="max-md:hidden"
            aria-expanded={creating}
            onClick={() => setCreating((c) => !c)}
          >
            <Plus className="size-4.5" strokeWidth={2} aria-hidden />
            {t("discounts.new")}
          </Button>
        }
      />
      <Button
        variant="ink"
        size="48"
        className="rounded-2xl md:hidden"
        aria-expanded={creating}
        onClick={() => setCreating((c) => !c)}
      >
        <Plus className="size-4.5" strokeWidth={2} aria-hidden />
        {t("discounts.new")}
      </Button>
      <AnimatePresence initial={false}>
        {creating && <NewCode onDone={() => setCreating(false)} />}
      </AnimatePresence>

      <div className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5">
        {STATES.map((k) => (
          <Chip
            key={k}
            pressed={state === k}
            count={data ? n(data.counts[k] ?? 0) : undefined}
            onClick={() => setState(k)}
          >
            {t(`discounts.states.${k}`)}
          </Chip>
        ))}
      </div>

      {!codes ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : codes.length === 0 ? (
        <EmptyState
          icon={<Tag strokeWidth={1.6} />}
          title={t("discounts.noMatch")}
          text={t("discounts.noMatchText")}
          action={
            <Button variant="white" size="44" onClick={() => setState("all")}>
              {t("clearFilters")}
            </Button>
          }
        />
      ) : (
        <>
          <section className={cn(card, "overflow-hidden max-md:hidden")}>
            <table className="w-full table-fixed text-[13.5px]">
              <thead className="bg-page">
                <tr>
                  <th scope="col" className={cn(th, "w-[16%]")}>
                    {t("discounts.cols.code")}
                  </th>
                  <th scope="col" className={cn(th, "w-[14%]")}>
                    {t("discounts.cols.scope")}
                  </th>
                  <th scope="col" className={cn(th, "w-[18%]")}>
                    {t("discounts.cols.used")}
                  </th>
                  <th scope="col" className={cn(th, "w-[10%] text-end")}>
                    {t("discounts.cols.cost")}
                  </th>
                  <th scope="col" className={cn(th, "w-[14%]")}>
                    {t("discounts.cols.dates")}
                  </th>
                  <th scope="col" className={cn(th, "w-[10%]")}>
                    {t("cols.status")}
                  </th>
                  <th scope="col" className={cn(th, "w-[9%] text-end")}>
                    {t("discounts.onDeals")}
                  </th>
                  <th scope="col" className={cn(th, "w-[9%] text-end")}>
                    {t("discounts.cols.on")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <CodeRow key={c.id} code={c} />
                ))}
              </tbody>
            </table>
          </section>
          <div className="flex flex-col gap-3 md:hidden">
            {codes.map((c) => (
              <CodeCard key={c.id} code={c} />
            ))}
          </div>
        </>
      )}
      <p className="flex items-center gap-2.5 rounded-md bg-navy-tint px-3.5 py-3 text-[13.5px] text-navy-text max-md:bg-transparent max-md:p-0 max-md:text-[12.5px] max-md:leading-[18px] max-md:text-text-label">
        <Info className="size-4.5 flex-none max-md:hidden" strokeWidth={1.8} aria-hidden />
        {t("discounts.split")}
      </p>
    </div>
  );
}

/** "10% off, up to $50", the scope, the dates and the usage, in the page's language. */
function useCode(c: AdminCode) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const price = (cents: number) => formatPrice(cents, locale);
  const day = (iso: string) => formatDate(iso, locale, { day: "numeric", month: "short" });
  const off =
    c.kind === "percent"
      ? c.maxCents
        ? t("discounts.percentUpTo", { n: n(c.percent ?? 0), max: price(c.maxCents) })
        : t("discounts.percentOff", { n: n(c.percent ?? 0) })
      : t("discounts.amountOff", { amount: price(c.amountCents ?? 0) });
  const what = [
    off,
    c.minTotalCents > 0 && t("discounts.over", { amount: price(c.minTotalCents) }),
    c.firstOrderOnly && t("discounts.firstOnly"),
  ]
    .filter(Boolean)
    .join(", ");
  return {
    what,
    scope:
      c.scope.kind === "cart"
        ? t("discounts.scopes.cart")
        : t(`discounts.scopeOf.${c.scope.kind}`, { name: c.scope.name ?? "" }),
    dates: c.endsAt
      ? t("discounts.fromTo", { from: day(c.startsAt), to: day(c.endsAt) })
      : t("discounts.from", { from: day(c.startsAt) }),
    used: c.maxUses
      ? t("discounts.usedOf", { used: n(c.usedCount), max: n(c.maxUses) })
      : t("discounts.usedNoLimit", { count: c.usedCount, n: n(c.usedCount) }),
    // An unlimited code shows a short bar, as in the frame
    width: c.maxUses ? Math.min(100, (c.usedCount / c.maxUses) * 100) : 12,
  };
}

function useToggle(c: AdminCode) {
  const t = useTranslations("Admin");
  const toggle = useAdminMutation((active: boolean) =>
    api.PATCH("/api/admin/discounts/{id}", { params: { path: { id: c.id } }, body: { active } }),
  );
  return {
    canToggle: c.state === "active" || c.state === "paused",
    on: c.state === "active",
    busy: toggle.isPending,
    set: (active: boolean) =>
      toggle.mutate(active, {
        onSuccess: () =>
          notify.success(t(active ? "discounts.resumed" : "discounts.paused", { code: c.code })),
        onError: () => notify.error(t("saveFailed")),
      }),
  };
}

/** Lists the code in the Deals banner while it works (GET /api/discounts/featured). */
function useDealsToggle(c: AdminCode) {
  const t = useTranslations("Admin");
  const toggle = useAdminMutation((showOnDeals: boolean) =>
    api.PATCH("/api/admin/discounts/{id}", {
      params: { path: { id: c.id } },
      body: { showOnDeals },
    }),
  );
  return {
    canToggle: c.state !== "ended",
    busy: toggle.isPending,
    set: (on: boolean) =>
      toggle.mutate(on, {
        onSuccess: () =>
          notify.success(t(on ? "discounts.dealsOn" : "discounts.dealsOff", { code: c.code })),
        onError: () => notify.error(t("saveFailed")),
      }),
  };
}

function UsageBar({ width, ended }: { width: number; ended: boolean }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-line-divider">
      <span
        className={cn(
          "block h-full rounded-full transition-[width] duration-500 ease-out",
          ended ? "bg-text-label" : "bg-ink",
        )}
        style={{ width: `${width}%` }}
      />
    </span>
  );
}

function CodeRow({ code: c }: { code: AdminCode }) {
  const t = useTranslations("Admin");
  const x = useCode(c);
  const s = useToggle(c);
  const d = useDealsToggle(c);
  return (
    <tr className="border-b border-line-divider last:border-0">
      <th scope="row" className="px-4 py-3.5 text-start font-normal">
        <b className="block font-mono text-sm" dir="ltr">
          {c.code}
        </b>
        <span className="text-[12.5px] text-text-label">{x.what}</span>
      </th>
      <td className="px-4 py-3.5 text-text-support">
        <span className="block truncate">{x.scope}</span>
      </td>
      <td className="px-4 py-3.5">
        <span className="mb-1.5 block text-[13px] tabular-nums">{x.used}</span>
        <UsageBar width={x.width} ended={c.state === "ended"} />
      </td>
      <td className="px-4 py-3.5 text-end font-bold tabular-nums">
        <Price cents={c.costCents} />
      </td>
      <td className="px-4 py-3.5 text-[13px] text-text-support tabular-nums">{x.dates}</td>
      <td className="px-4 py-3.5">
        <StatusPill tone={stateTone[c.state]}>{t(`discounts.states.${c.state}`)}</StatusPill>
      </td>
      <td className="px-4 py-3.5">
        {d.canToggle && (
          <Switch
            className="ms-auto"
            checked={c.showOnDeals}
            disabled={d.busy}
            aria-label={t("discounts.dealsLabel", { code: c.code })}
            onCheckedChange={d.set}
          />
        )}
      </td>
      <td className="px-4 py-3.5">
        {s.canToggle && (
          <Switch
            className="ms-auto"
            checked={s.on}
            disabled={s.busy}
            aria-label={t("discounts.liveLabel", { code: c.code })}
            onCheckedChange={s.set}
          />
        )}
      </td>
    </tr>
  );
}

function CodeCard({ code: c }: { code: AdminCode }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const x = useCode(c);
  const s = useToggle(c);
  const d = useDealsToggle(c);
  return (
    <article className={cn(mcard, "flex flex-col gap-2.5 p-4")}>
      <div className="flex items-center justify-between gap-2.5">
        <b className="text-[17px] tracking-[0.06em] tabular-nums" dir="ltr">
          {c.code}
        </b>
        <StatusPill tone={stateTone[c.state]}>{t(`discounts.states.${c.state}`)}</StatusPill>
      </div>
      <span className="text-[13px] leading-[18px]">
        <b className="block">{x.what}</b>
        <span className="text-text-label">
          {x.scope} · {x.dates}
        </span>
      </span>
      <div className="flex flex-col gap-1">
        <UsageBar width={x.width} ended={c.state === "ended"} />
        <span className="flex justify-between text-[12.5px] text-text-label tabular-nums">
          <span>{x.used}</span>
          <span>{t("discounts.costShort", { amount: formatPrice(c.costCents, locale) })}</span>
        </span>
      </div>
      {s.canToggle && (
        <div className="flex items-center justify-between border-t border-line-divider pt-2.5">
          <span className="text-[13px] text-text-label">{t("discounts.canUse")}</span>
          <Switch
            checked={s.on}
            disabled={s.busy}
            aria-label={t("discounts.liveLabel", { code: c.code })}
            onCheckedChange={s.set}
          />
        </div>
      )}
      {d.canToggle && (
        <div className="flex items-center justify-between border-t border-line-divider pt-2.5">
          <span className="text-[13px] text-text-label">{t("discounts.showOnDeals")}</span>
          <Switch
            checked={c.showOnDeals}
            disabled={d.busy}
            aria-label={t("discounts.dealsLabel", { code: c.code })}
            onCheckedChange={d.set}
          />
        </div>
      )}
    </article>
  );
}

/** Dollars typed in a field, as whole cents; empty is undefined. */
const toCents = (text: string) => {
  const v = parseFloat(text.replace(/[^0-9.]/g, ""));
  return Number.isFinite(v) ? Math.round(v * 100) : undefined;
};
const toInt = (text: string) => {
  const v = parseInt(text.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(v) ? v : undefined;
};
/** A date field's day, at the start (or the end) of that day where the admin is. */
const dayIso = (day: string, end?: boolean) =>
  day ? new Date(`${day}T${end ? "23:59:59" : "00:00:00"}`).toISOString() : undefined;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function NewCode({ onDone }: { onDone: () => void }) {
  const t = useTranslations("Admin");
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [f, setF] = useState({
    code: "",
    value: "",
    max: "",
    min: "",
    starts: today(),
    ends: "",
    uses: "",
    perUser: "1",
  });
  const [scope, setScope] = useState<Scope>("cart");
  const [target, setTarget] = useState<{ id: string; label: string }>();
  const [first, setFirst] = useState(false);
  const create = useAdminMutation(() =>
    api.POST("/api/admin/discounts", {
      body: {
        code: f.code,
        kind,
        ...(kind === "percent"
          ? { percent: toInt(f.value) ?? 0, maxCents: toCents(f.max) }
          : { amountCents: toCents(f.value) ?? 0 }),
        scope: scope === "cart" ? { kind: "cart" } : { kind: scope, id: target?.id },
        minTotalCents: toCents(f.min) ?? 0,
        startsAt: dayIso(f.starts),
        endsAt: dayIso(f.ends, true),
        maxUses: toInt(f.uses),
        maxUsesPerUser: toInt(f.perUser),
        firstOrderOnly: first,
        active: true,
      },
    }),
  );
  const errors = fieldsOf(create.error);
  const firstError = Object.values(errors)[0];
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  const field = (
    k: keyof typeof f,
    label: string,
    props: React.ComponentProps<typeof Input>,
    error?: string,
    className?: string,
  ) => (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={`code-${k}`}>{label}</Label>
      <Input id={`code-${k}`} value={f[k]} onChange={set(k)} aria-invalid={!!error} {...props} />
    </div>
  );
  const percent = kind === "percent";

  return (
    <motion.section
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div className={cn(panel, "flex flex-col gap-4 p-5 max-md:gap-3 max-md:p-4")}>
        <h2 className="text-lg font-extrabold tracking-tight max-md:text-[15px] max-md:font-bold">
          {t("discounts.new")}
        </h2>
        <div className="grid grid-cols-4 gap-3 max-md:grid-cols-1">
          {field(
            "code",
            t("discounts.form.code"),
            {
              placeholder: t("discounts.form.codeHint"),
              dir: "ltr",
              className:
                "font-mono uppercase placeholder:font-sans placeholder:normal-case max-md:text-base max-md:font-bold max-md:tracking-[0.06em]",
            },
            errors.code,
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-text-body max-md:sr-only">
              {t("discounts.form.type")}
            </span>
            <Segmented
              aria-label={t("discounts.form.type")}
              value={kind}
              onValueChange={(v) => setKind(v as "percent" | "fixed")}
              className="h-11.5 max-md:h-12"
              options={[
                { value: "percent", label: t("discounts.form.percent") },
                { value: "fixed", label: t("discounts.form.amount") },
              ]}
            />
          </div>
          {field(
            "value",
            t(percent ? "discounts.form.percentOff" : "discounts.form.amountOff"),
            {
              inputMode: "decimal",
              placeholder: t(percent ? "discounts.form.percentHint" : "discounts.form.amountHint"),
            },
            errors.percent ?? errors.amountCents,
          )}
          {field(
            "max",
            t("discounts.form.max"),
            {
              inputMode: "decimal",
              disabled: !percent,
              placeholder: t(percent ? "discounts.form.maxHint" : "discounts.form.maxFixed"),
            },
            errors.maxCents,
            "max-md:hidden",
          )}
          <div className="flex flex-col gap-1.5 max-md:hidden">
            <Label>{t("discounts.form.scope")}</Label>
            <Select
              aria-label={t("discounts.form.scope")}
              value={scope}
              onValueChange={(v) => {
                setScope((v as Scope) ?? "cart");
                setTarget(undefined);
              }}
              items={(["cart", "category", "product", "store"] as const).map((s) => ({
                value: s,
                label: t(`discounts.scopes.${s}`),
              }))}
            />
          </div>
          {scope !== "cart" && (
            <div className="flex flex-col gap-1.5 max-md:hidden">
              <ScopePicker kind={scope} value={target} onPick={setTarget} />
              {errors["scope.id"] && (
                <span className="text-[13px] text-error-text">{errors["scope.id"]}</span>
              )}
            </div>
          )}
          {field(
            "min",
            t("discounts.form.min"),
            { inputMode: "decimal", placeholder: t("discounts.form.minHint") },
            errors.minTotalCents,
            "max-md:hidden",
          )}
          {field(
            "starts",
            t("discounts.form.starts"),
            { type: "date" },
            errors.startsAt,
            "max-md:hidden",
          )}
          {field(
            "ends",
            t("discounts.form.ends"),
            { type: "date" },
            errors.endsAt,
            "max-md:hidden",
          )}
          {field(
            "uses",
            t("discounts.form.uses"),
            { inputMode: "numeric", placeholder: t("discounts.form.noLimit") },
            errors.maxUses,
            "max-md:hidden",
          )}
          {field(
            "perUser",
            t("discounts.form.perUser"),
            { inputMode: "numeric", placeholder: t("discounts.form.noLimit") },
            errors.maxUsesPerUser,
            "max-md:hidden",
          )}
          <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2.5 self-end text-[13.5px] text-text-body max-md:hidden">
            <Checkbox checked={first} onCheckedChange={setFirst} />
            {t("discounts.form.firstOnly")}
          </label>
        </div>
        {firstError && (
          <p
            role="alert"
            className="rounded-[10px] bg-error-tint px-3 py-2.5 text-[13px] font-semibold text-error-text max-md:rounded-xl"
          >
            {firstError}
          </p>
        )}
        <div className="flex gap-2 max-md:grid max-md:grid-cols-1">
          <Button
            disabled={create.isPending}
            className="max-md:h-12"
            onClick={() =>
              create.mutate(undefined, {
                onSuccess: () => {
                  notify.success(t("discounts.created", { code: f.code.toUpperCase() }));
                  onDone();
                },
                onError: (e) => !Object.keys(fieldsOf(e)).length && notify.error(t("saveFailed")),
              })
            }
          >
            {t("discounts.create")}
          </Button>
          <Button variant="white" className="max-md:hidden" onClick={onDone}>
            {t("cancel")}
          </Button>
        </div>
      </div>
    </motion.section>
  );
}

/** Picks the category, product or store a code applies to; products and stores by search. */
function ScopePicker({
  kind,
  value,
  onPick,
}: {
  kind: Exclude<Scope, "cart">;
  value?: { id: string; label: string };
  onPick: (v: { id: string; label: string }) => void;
}) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const [typed, setTyped] = useState("");
  const q = useDeferredValue(typed.trim());
  const categories = useAdminCategories().data;
  const products = useAdminProducts({ q: q || undefined, status: "all", page: 1 }).data?.products;
  const sellers = useAdminUsers({ q: q || undefined, type: "sellers", page: 1 }).data?.users;
  const label = t(`discounts.form.pick.${kind}`);

  if (kind === "category") {
    return (
      <>
        <Label>{label}</Label>
        <Select
          aria-label={label}
          value={value?.id ?? ""}
          placeholder={t("pick")}
          onValueChange={(v) => {
            const c = categories?.find((x) => x.id === v);
            if (c) onPick({ id: c.id, label: c.name[locale] });
          }}
          items={(categories ?? []).map((c) => ({ value: c.id, label: c.name[locale] }))}
        />
      </>
    );
  }
  const options =
    kind === "product"
      ? (products ?? []).map((p) => ({ id: p.id, label: p.title }))
      : (sellers ?? []).flatMap((u) => (u.store ? [{ id: u.store.id, label: u.store.name }] : []));
  return (
    <SearchPick
      id={`pick-${kind}`}
      label={label}
      value={value}
      typed={typed}
      onType={setTyped}
      options={options}
      onPick={onPick}
    />
  );
}
