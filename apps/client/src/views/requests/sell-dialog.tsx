"use client";

import { Check, Upload, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { countryItems } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { useCategories } from "@/modules/catalog/use-catalog";
import {
  type ApiError,
  MAX_FILE_BYTES,
  SELL_CONDITIONS,
  STARTING_SIZES,
  useSendSellerRequest,
} from "@/modules/requests/use-requests";
import {
  type Files,
  PARTS,
  type Part,
  problems,
  type SellForm as Form,
} from "@/modules/requests/sell-form";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Chip } from "@/ui/chip";
import { Dialog, DialogContent, DialogHeader } from "@/ui/dialog";
import { FieldCounter, FieldHint, ProblemsBox } from "@/ui/field";
import { Input } from "@/ui/input";
import { Segmented } from "@/ui/segmented";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";

const label = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-text-body";

/** Become a seller in a modal on the Requests page: store, what they sell, contact. */
export function SellDialog({
  open,
  onOpenChange,
  me,
  rejected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  me: { name: string; email?: string | null };
  rejected?: string;
}) {
  const t = useTranslations("Sell");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-200 gap-5">
        <DialogHeader title={t("title")} description={t("sub")} />
        <SellForm me={me} rejected={rejected} onSent={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SellForm({
  me,
  rejected,
  onSent,
}: {
  me: { name: string; email?: string | null };
  rejected?: string;
  onSent: () => void;
}) {
  const t = useTranslations("Sell");
  const locale = useLocale() as Locale;
  const { data: tree } = useCategories();
  const send = useSendSellerRequest();
  const countries = useMemo(() => countryItems(locale), [locale]);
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
    agree: false,
  });
  const [files, setFiles] = useState<Files>({});
  // No problems shown until the first try
  const [tried, setTried] = useState(false);
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setF((old) => ({ ...old, [key]: value }));
    setServerProblems([]);
  };

  const missing = problems(f, files);
  const done = PARTS.map((p) => !missing.some((m) => m.part === p));
  const shown = tried ? missing : [];
  const bad = (key: string) => shown.some((m) => m.key === key);
  const messages = [...shown.map((m) => t(`errors.${m.key}`)), ...serverProblems];

  function submit() {
    if (missing.length) return setTried(true);
    const body = new FormData();
    const { categories, agree, ...rest } = f;
    for (const [k, v] of Object.entries(rest)) body.append(k, v.trim());
    for (const c of categories) body.append("categories", c);
    body.append("agree", String(agree));
    body.append("logo", files.logo!);
    send.mutate(body, {
      onSuccess: () => {
        notify.success(t("sentTitle"));
        onSent();
      },
      onError: (err) => {
        const e = (err as ApiError).error;
        setServerProblems(e?.fields ? Object.values(e.fields) : [e?.message ?? t("failed")]);
      },
    });
  }

  const n = (v: number) => formatNumber(v, locale);
  const parts: Record<Part, React.ReactNode> = {
    store: (
      <div className="grid grid-cols-[minmax(0,1fr)_240px] gap-5 max-md:grid-cols-1 max-md:gap-3.5">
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
          onChange={(file) => setFiles({ logo: file })}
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
            items={countries}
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
  };

  return (
    <>
      {rejected && <ProblemsBox title={t("rejectedTitle")} problems={[rejected]} />}

      {PARTS.map((p, i) => (
        <section
          key={p}
          aria-labelledby={`part-${p}`}
          className="flex flex-col gap-4 border-t border-line-divider pt-5 max-md:gap-3.5 max-md:border-0 max-md:pt-1"
        >
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-8 flex-none items-center justify-center rounded-full text-sm font-extrabold transition-colors duration-(--duration-base)",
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
              <h3 id={`part-${p}`} className="text-base font-extrabold">
                {t(`parts.${p}`)}
              </h3>
              <span className="text-[13px] text-text-label max-md:text-[12.5px]">
                {t(`parts.${p}Sub`)}
              </span>
            </span>
          </div>
          {parts[p]}
        </section>
      ))}

      <div className="flex flex-col gap-3.5 border-t border-line-divider pt-5 max-md:border-0 max-md:pt-1">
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
              className="overflow-hidden"
            >
              <ProblemsBox title={t("fix")} problems={messages} />
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-center gap-2.5 max-md:flex-col max-md:items-stretch">
          <Button onClick={submit} aria-busy={send.isPending} className="max-md:h-13">
            {t("send")}
          </Button>
          <span className="flex-1" />
          <span className="text-[12.5px] text-text-label max-md:text-center">{t("oneOpen")}</span>
        </div>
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
