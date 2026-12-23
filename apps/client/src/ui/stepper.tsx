"use client";

import { NumberField } from "@base-ui/react/number-field";
import { Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

// The page's own digits, as formatNumber writes them (Kurdish borrows Arabic number data)
const digits: Record<string, string> = {
  fa: "fa-u-nu-arabext",
  ar: "ar-u-nu-arab",
  ckb: "ar-u-nu-arab",
};

const stepButton =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink transition-colors duration-(--duration-fast) ease-out hover:bg-line-control disabled:cursor-default disabled:text-line-strong disabled:hover:bg-transparent";

// Stock stepper: minus, value, plus on a 44 px grey track (seller offers, cart quantity)
export function Stepper({
  className,
  "aria-label": ariaLabel,
  ...props
}: NumberField.Root.Props & { "aria-label": string }) {
  const t = useTranslations("Common");
  const locale = useLocale();
  return (
    <NumberField.Root
      locale={digits[locale] ?? locale}
      className={cn("inline-flex", className)}
      {...props}
    >
      <NumberField.Group className="flex h-11 items-center rounded-lg bg-soft">
        <NumberField.Decrement className={stepButton} aria-label={t("decrease")}>
          <Minus className="size-4.5" strokeWidth={1.8} aria-hidden />
        </NumberField.Decrement>
        <NumberField.Input
          aria-label={ariaLabel}
          className="h-8 w-10 rounded-md bg-transparent text-center text-[15px] font-bold tabular-nums transition-colors duration-(--duration-fast) ease-out outline-none focus:bg-surface"
        />
        <NumberField.Increment className={stepButton} aria-label={t("increase")}>
          <Plus className="size-4.5" strokeWidth={1.8} aria-hidden />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}
