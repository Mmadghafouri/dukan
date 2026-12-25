"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { formatNumber } from "@/i18n/format";
import { cn } from "@/lib/utils";

// Stacks a Label, its field and a hint or counter. The hint stays outside the <label>
// so it is not read as part of the field's name.
export function Field({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex min-w-0 flex-col gap-1.5", className)} {...props} />;
}

// 12 px grey hint below a field; link it with aria-describedby on the field
export function FieldHint({ className, ...props }: React.ComponentProps<"span">) {
  return <span className={cn("text-xs font-medium text-text-label", className)} {...props} />;
}

// Live counter for limited text, e.g. "81 of 160", in the page's own digits
export function FieldCounter({
  value,
  max,
  ...props
}: { value: string; max: number } & React.ComponentProps<"span">) {
  const t = useTranslations("Common");
  const locale = useLocale() as Locale;
  return (
    <FieldHint className="tabular-nums" {...props}>
      {t("counter", { count: formatNumber(value.length, locale), max: formatNumber(max, locale) })}
    </FieldHint>
  );
}

// The red box above a main action: one line per missing item
export function ProblemsBox({
  id,
  title,
  problems,
}: {
  id?: string;
  title?: string;
  problems: string[];
}) {
  if (problems.length === 0) return null;
  return (
    <div
      id={id}
      role="alert"
      className="flex flex-col gap-1 rounded-md bg-error-tint px-3.5 py-3 text-[13.5px] text-error-text"
    >
      {title && <b>{title}</b>}
      {problems.map((p) => (
        <span key={p}>{p}</span>
      ))}
    </div>
  );
}
