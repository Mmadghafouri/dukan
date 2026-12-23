"use client";

import { Check, ChevronLeft, Lock, Upload, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { useCategories } from "@/modules/catalog/use-catalog";
import { useAutoProcessing } from "@/modules/orders/use-orders";
import {
  type ApiError,
  BANKS,
  COUNTRIES,
  ID_TYPES,
  MAX_FILE_BYTES,
  SELL_CONDITIONS,
  STARTING_SIZES,
  useSellerRequest,
  useSendSellerRequest,
} from "@/modules/requests/use-requests";
import { Button, buttonVariants } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Chip } from "@/ui/chip";
import { FieldCounter, FieldHint, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Segmented } from "@/ui/segmented";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { Textarea } from "@/ui/textarea";
import { RequestSteps } from "./request-steps";
import {
  type Files,
  PARTS,
  type Part,
  problems,
  type SellForm as Form,
} from "@/modules/requests/sell-form";

const card =
  "flex flex-col gap-4.5 rounded-2xl border border-line-card bg-surface p-6 max-md:gap-3.5 max-md:rounded-3xl max-md:border-0 max-md:p-4";
const label = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-text-body";
/** Become a seller (A v2 · Become a seller, M-SellApply): the form, then its live status. */
export function SellView() {
  const t = useTranslations("Sell");
  const { data: me } = useMe();
  const { data: request, isPending } = useSellerRequest();
  if (!me || isPending) return <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />;

  const seller = me.roles.includes("seller");
  if (seller || request?.status === "pending" || request?.status === "approved") {
    return (
      <>
        <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
          {t("title")}
        </h1>
        <Sent name={request?.name} />
      </>
    );
  }
  return <SellForm key={me.id} me={me} rejected={request?.rejectReason} />;
}

/** Request sent: Sent, In review and Approved moving live, then the store is open. */
function Sent({ name }: { name?: string }) {
  const t = useTranslations("Sell");
  const locale = useLocale() as Locale;
  const { data: request } = useSellerRequest();
  const { data: auto } = useAutoProcessing();
  const open = !request || request.status === "approved";
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={cn(
        card,
        "items-start p-7 max-md:items-center max-md:px-5 max-md:py-7 max-md:text-center",
      )}
    >
      <span className="flex size-14 items-center justify-center rounded-[18px] bg-pill-green text-pill-green-text max-md:size-18 max-md:rounded-3xl">
        <Check className="size-7 max-md:size-8.5" strokeWidth={2.4} aria-hidden />
      </span>
      <div>
        <h2 className="text-[22px] font-extrabold max-md:text-xl">
          {open ? t("approvedTitle") : t("sentTitle")}
        </h2>
        <p className="mt-1.5 max-w-160 text-sm leading-relaxed text-text-body max-md:text-[13.5px]">
          {open
            ? name
              ? t("approvedText", { store: name })
              : t("hasStore")
            : auto?.on
              ? t("sentAuto", { s: formatNumber(auto.seconds, locale) })
              : t("sentOff")}
        </p>
      </div>
      {request && (
        <div className="w-full max-w-140">
          <RequestSteps request={request} />
        </div>
      )}
      <div className="flex gap-2.5 max-md:w-full max-md:flex-col">
        {open ? (
          <Link href="/seller/dashboard" className={buttonVariants({ className: "max-md:h-13" })}>
            {t("openSeller")}
          </Link>
        ) : null}
        <Link
          href="/account/requests"
          className={buttonVariants({ variant: open ? "white" : "red", className: "max-md:h-13" })}
        >
          {t("seeRequests")}
        </Link>
      </div>
    </motion.article>
  );
}

function SellForm({
  me,
  rejected,
}: {
  me: { name: string; email?: string | null };
  rejected?: string;
}) {
  const t = useTranslations("Sell");
  const locale = useLocale() as Locale;
  const { data: tree } = useCategories();
  const send = useSendSellerRequest();
  const [f, setF] = useState<Form>({
    name: "",
    description: "",
    categories: [],
    condition: "both",
    startingSize: "21-100",
    email: me.email ?? "",
    phone: "",
    country: "IQ",
    city: "",
    idType: "national_id",
    idNumber: "",
    holder: me.name,
    bank: "",
    iban: "",
    agree: false,
  });
  const [files, setFiles] = useState<Files>({});
  const [step, setStep] = useState(0);
  // Which parts show their problems: none until the first try
  const [tried, setTried] = useState<"none" | "step" | "all">("none");
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((old) => ({ ...old, [key]: value }));
    setServerProblems([]);
  };

  const missing = problems(f, files);
  const done = PARTS.map((p) => !missing.some((m) => m.part === p));
  const shown =
    tried === "all"
      ? missing
      : tried === "step"
        ? missing.filter((m) => m.part === PARTS[step])
        : [];
  const bad = (key: string) => shown.some((m) => m.key === key);
  const messages = [...shown.map((m) => t(`errors.${m.key}`)), ...serverProblems];

  function submit() {
    if (missing.length) return setTried("all");
    const body = new FormData();
    const { categories, agree, iban, ...rest } = f;
    for (const [k, v] of Object.entries(rest)) body.append(k, v.trim());
    for (const c of categories) body.append("categories", c);
    body.append("iban", iban);
    body.append("agree", String(agree));
    body.append("logo", files.logo!);
    body.append("idFront", files.idFront!);
    body.append("idBack", files.idBack!);
    send.mutate(body, {
      // The result replaces the long form
      onSuccess: () => window.scrollTo({ top: 0 }),
      onError: (err) => {
        const e = (err as ApiError).error;
        setServerProblems(e?.fields ? Object.values(e.fields) : [e?.message ?? t("failed")]);
      },
    });
  }
  function next() {
    if (step === PARTS.length - 1) return submit();
    if (!done[step]) return setTried("step");
    setTried("none");
    setStep(step + 1);
    window.scrollTo({ top: 0 });
  }

  const n = (v: number) => formatNumber(v, locale);
  const onMobile = (i: number) => (i === step ? "" : "max-md:hidden");
  const parts: Record<Part, React.ReactNode> = {
    store: (
      <div className="grid grid-cols-[minmax(0,1fr)_260px] gap-5 max-md:grid-cols-1 max-md:gap-3.5">
        <div className="flex flex-col gap-4 max-md:gap-3.5">
          <label className={label}>
            {t("name")}
            <Input
              value={f.name}
              maxLength={40}
              aria-invalid={bad("name")}
              onChange={(e) => set("name", e.target.value)}
              placeholder={t("namePlaceholder")}
              className="font-normal"
            />
            <FieldHint>{t("nameHint")}</FieldHint>
          </label>
          <label className={label}>
            {t("description")}
            <Textarea
              value={f.description}
              maxLength={160}
              aria-invalid={bad("description")}
              onChange={(e) => set("description", e.target.value)}
              placeholder={t("descriptionPlaceholder")}
              className="font-normal"
            />
            <FieldCounter value={f.description} max={160} />
          </label>
        </div>
        <FilePick
          label={t("logo")}
          hint={t("logoHint")}
          accept="image/jpeg,image/png,image/webp"
          file={files.logo}
          invalid={bad("logo")}
          tall
          onChange={(file) => setFiles((x) => ({ ...x, logo: file }))}
        />
      </div>
    ),
    sell: (
      <>
        <div role="group" aria-label={t("parts.sellSub")} className="flex flex-wrap gap-2">
          {(tree ?? []).map((c) => {
            const on = f.categories.includes(c.slug);
            const full = f.categories.length >= 3;
            return (
              <Chip
                key={c.slug}
                pressed={on}
                aria-disabled={!on && full}
                onClick={() =>
                  on
                    ? set(
                        "categories",
                        f.categories.filter((s) => s !== c.slug),
                      )
                    : !full && set("categories", [...f.categories, c.slug])
                }
                className={cn("h-10 font-semibold max-md:h-11", !on && full && "text-text-label")}
              >
                {c.name}
              </Chip>
            );
          })}
          {!tree && <Skeleton className="h-10 w-full" />}
        </div>
        <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1 max-md:gap-3.5">
          <div className={label}>
            {t("condition")}
            <Segmented
              aria-label={t("condition")}
              value={f.condition}
              onValueChange={(v) => set("condition", v as Form["condition"])}
              options={SELL_CONDITIONS.map((c) => ({ value: c, label: t(`conditions.${c}`) }))}
            />
          </div>
          <label className={label}>
            {t("startingSize")}
            <Select
              aria-label={t("startingSize")}
              value={f.startingSize}
              onValueChange={(v) => v && set("startingSize", v as Form["startingSize"])}
              items={STARTING_SIZES.map((s) => ({ value: s, label: t(`sizes.${s}`) }))}
              className="font-normal"
            />
          </label>
        </div>
      </>
    ),
    contact: (
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 max-md:grid-cols-1 max-md:gap-3.5">
        <label className={label}>
          {t("email")}
          <Input
            type="email"
            value={f.email}
            aria-invalid={bad("email")}
            onChange={(e) => set("email", e.target.value)}
            placeholder="you@example.com"
            className="font-normal"
          />
        </label>
        <label className={label}>
          {t("phone")}
          <Input
            type="tel"
            inputMode="tel"
            value={f.phone}
            aria-invalid={bad("phone")}
            onChange={(e) => set("phone", e.target.value)}
            placeholder="+964 7XX XXX XXXX"
            className="font-normal"
          />
          <FieldHint>{t("phoneHint")}</FieldHint>
        </label>
        <label className={label}>
          {t("country")}
          <Select
            aria-label={t("country")}
            value={f.country}
            onValueChange={(v) => v && set("country", v as Form["country"])}
            items={COUNTRIES.map((c) => ({ value: c, label: t(`countries.${c}`) }))}
            className="font-normal"
          />
        </label>
        <label className={label}>
          {t("city")}
          <Input
            value={f.city}
            maxLength={60}
            aria-invalid={bad("city")}
            onChange={(e) => set("city", e.target.value)}
            placeholder={t("cityPlaceholder")}
            className="font-normal"
          />
        </label>
      </div>
    ),
    identity: (
      <>
        <div className="grid grid-cols-2 gap-x-5 gap-y-4 max-md:grid-cols-1 max-md:gap-3.5">
          <div className={label}>
            {t("document")}
            <Segmented
              aria-label={t("document")}
              value={f.idType}
              onValueChange={(v) => set("idType", v as Form["idType"])}
              options={ID_TYPES.map((c) => ({ value: c, label: t(`idTypes.${c}`) }))}
            />
          </div>
          <label className={label}>
            {t("idNumber")}
            <Input
              value={f.idNumber}
              maxLength={30}
              dir="ltr"
              aria-invalid={bad("idNumber")}
              onChange={(e) => set("idNumber", e.target.value)}
              placeholder={t("idNumberPlaceholder")}
              className="font-normal rtl:text-end"
            />
          </label>
          {(["idFront", "idBack"] as const).map((k) => (
            <FilePick
              key={k}
              label={t(k === "idFront" ? "front" : "back")}
              hint={t("idHint")}
              accept="image/jpeg,image/png"
              file={files[k]}
              invalid={bad("idFiles") && !files[k]}
              onChange={(file) => setFiles((x) => ({ ...x, [k]: file }))}
            />
          ))}
        </div>
        <p className="flex items-center gap-2.5 rounded-md bg-navy-tint px-3.5 py-3 text-[13.5px] text-navy-text max-md:rounded-lg max-md:text-[12.5px]">
          <Lock className="size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
          {t("demoNote")}
        </p>
      </>
    ),
    payouts: (
      <>
        <div className="grid grid-cols-2 gap-x-5 gap-y-4 max-md:grid-cols-1 max-md:gap-3.5">
          <label className={label}>
            {t("holder")}
            <Input
              value={f.holder}
              maxLength={80}
              aria-invalid={bad("holder")}
              onChange={(e) => set("holder", e.target.value)}
              placeholder={t("holderPlaceholder")}
              className="font-normal"
            />
          </label>
          <label className={label}>
            {t("bank")}
            <Select
              aria-label={t("bank")}
              value={f.bank || null}
              placeholder={t("chooseBank")}
              onValueChange={(v) => v && set("bank", v)}
              items={BANKS.map((b) => ({ value: b, label: t(`banks.${b}`) }))}
              className={cn("font-normal", bad("bank") && "border-brand")}
            />
          </label>
          <label className={cn(label, "col-span-full")}>
            {t("iban")}
            <Input
              value={f.iban}
              maxLength={34}
              dir="ltr"
              aria-invalid={bad("iban")}
              onChange={(e) => set("iban", e.target.value)}
              placeholder="IQ00 0000 0000 0000 0000 000"
              className="font-normal rtl:text-end"
            />
            <FieldHint>{t("ibanHint")}</FieldHint>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2.5 max-md:hidden">
          {[
            [`${n(5)}%`, t("commission")],
            ["$0", t("monthly")],
            [t("releaseDays"), t("toAvailable")],
          ].map(([big, small]) => (
            <div key={small} className="rounded-md bg-page px-3.5 py-3">
              <b className="block text-[17px] tabular-nums">{big}</b>
              <span className="text-[12.5px] text-text-label">{small}</span>
            </div>
          ))}
        </div>
      </>
    ),
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:flex-nowrap max-md:items-baseline">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">{t("sub")}</p>
        </div>
        <span className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-bold text-surface tabular-nums max-md:hidden">
          {t("partsDone", { n: n(done.filter(Boolean).length) })}
        </span>
        <span className="text-[12.5px] text-text-label tabular-nums md:hidden">
          {t("stepOf", { n: n(step + 1) })}
        </span>
      </div>

      {rejected && <ProblemsBox title={t("rejectedTitle")} problems={[rejected]} />}

      <ol aria-label={t("steps")} className="grid grid-cols-5 gap-1.5 md:hidden">
        {PARTS.map((p, i) => (
          <li
            key={p}
            className="flex flex-col gap-1.5"
            aria-current={i === step ? "step" : undefined}
          >
            <span
              className={cn(
                "h-1 rounded-full transition-colors duration-(--duration-base)",
                i <= step ? "bg-brand" : "bg-line-control",
              )}
            />
            <span
              className={cn(
                "text-center text-[11px]",
                i === step ? "font-extrabold text-ink" : "font-semibold text-text-label",
              )}
            >
              {t(`short.${p}`)}
            </span>
          </li>
        ))}
      </ol>

      {PARTS.map((p, i) => (
        <article key={p} aria-labelledby={`part-${p}`} className={cn(card, onMobile(i))}>
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-8 flex-none items-center justify-center rounded-full text-sm font-extrabold transition-colors duration-(--duration-base) max-md:hidden",
                done[i] ? "bg-pill-green text-pill-green-text" : "bg-soft text-text-body",
              )}
            >
              {done[i] ? (
                <Check className="size-4" strokeWidth={2.6} aria-label={t("partDone")} />
              ) : (
                n(i + 1)
              )}
            </span>
            <span className="flex-1">
              <h2 id={`part-${p}`} className="text-lg font-extrabold max-md:text-base">
                {t(`parts.${p}`)}
              </h2>
              <span className="text-[13px] text-text-label max-md:text-[12.5px]">
                {t(`parts.${p}Sub`)}
              </span>
            </span>
          </div>
          {parts[p]}
        </article>
      ))}

      <article className={cn(card, "gap-3.5 px-6 py-5 max-md:px-4", onMobile(PARTS.length - 1))}>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink max-md:items-start max-md:text-[13.5px]">
          <Checkbox
            checked={f.agree}
            onCheckedChange={(v) => set("agree", v)}
            aria-invalid={bad("agree")}
          />
          {t("agree")}
        </label>
        <AnimatePresence>
          {messages.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="overflow-hidden max-md:hidden"
            >
              <ProblemsBox title={t("fix")} problems={messages} />
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-center gap-2.5 max-md:hidden">
          <Button onClick={submit} aria-busy={send.isPending}>
            {t("send")}
          </Button>
          <span className="flex-1" />
          <span className="text-[12.5px] text-text-label">{t("oneOpen")}</span>
        </div>
      </article>

      {/* Mobile: this step's problems, then the Continue bar above the dock */}
      {messages.length > 0 && (
        <div className="md:hidden">
          <ProblemsBox problems={messages} />
        </div>
      )}
      <div className="sticky bottom-24 z-20 flex gap-2 rounded-3xl bg-surface p-2 shadow-[0_10px_30px_rgb(15_17_21/0.12)] md:hidden">
        {step > 0 && (
          <Button
            variant="soft"
            size="52"
            aria-label={t("previous")}
            onClick={() => {
              setTried("none");
              setStep(step - 1);
            }}
            className="w-13 flex-none rounded-lg px-0"
          >
            <ChevronLeft className="size-5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
          </Button>
        )}
        <Button size="52" onClick={next} aria-busy={send.isPending} className="flex-1 rounded-lg">
          {step === PARTS.length - 1 ? t("send") : t("continue")}
        </Button>
      </div>
    </>
  );
}

/** A file field: a dashed box to pick a file, then the file's name with Remove. */
function FilePick({
  label: name,
  hint,
  accept,
  file,
  invalid,
  tall,
  onChange,
}: {
  label: string;
  hint: string;
  accept: string;
  file?: File;
  invalid: boolean;
  tall?: boolean;
  onChange: (file?: File) => void;
}) {
  const t = useTranslations("Sell");
  const input = useRef<HTMLInputElement>(null);
  const [tooBig, setTooBig] = useState(false);
  const preview = useMemo(() => file && URL.createObjectURL(file), [file]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <div className={label}>
      {name}
      {file ? (
        <div className="flex h-24 items-center gap-3 rounded-md bg-pill-green px-3.5 max-md:h-auto max-md:rounded-2xl max-md:py-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the picked file */}
          <img
            src={preview}
            alt=""
            className="h-10 w-14 flex-none rounded-sm bg-page object-cover max-md:h-8 max-md:w-11"
          />
          <span className="min-w-0 flex-1 text-[13px]">
            <b className="block truncate" dir="ltr">
              {file.name}
            </b>
            <span className="font-semibold text-pill-green-text">{t("uploaded")}</span>
          </span>
          <button
            type="button"
            aria-label={t("remove", { what: name })}
            onClick={() => onChange(undefined)}
            className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-full bg-surface text-text-body max-md:size-11"
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={cn(
            "flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-[1.5px] border-dashed bg-page font-normal text-ink max-md:h-28 max-md:rounded-2xl",
            tall ? "h-40" : "h-24",
            invalid || tooBig ? "border-brand" : "border-line-strong",
          )}
        >
          <Upload className="size-5 text-text-support" strokeWidth={1.8} aria-hidden />
          <b className="text-[13.5px]">{t("chooseFile")}</b>
          <span className="text-xs text-text-label">{tooBig ? t("errors.tooBig") : hint}</span>
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        aria-label={name}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = ""; // so the same file can be picked again
          if (!picked) return;
          setTooBig(picked.size > MAX_FILE_BYTES);
          if (picked.size <= MAX_FILE_BYTES) onChange(picked);
        }}
      />
    </div>
  );
}
