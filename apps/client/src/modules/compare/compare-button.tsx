"use client";

import { Check, GitCompareArrows } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useCompare } from "./use-compare";

const looks = {
  // Above the card's link, which covers the whole card
  card: "relative z-2 h-9 rounded-[10px] text-[13px] max-md:h-10",
  // Matches Save to a list under the buy box
  button: "h-11.5 w-full rounded-md text-sm max-md:rounded-lg",
};

/** Adds the product to the compare tray, or takes it out (A · Adding products). */
export function CompareButton({
  slug,
  look,
  className,
}: {
  slug: string;
  look: keyof typeof looks;
  className?: string;
}) {
  const t = useTranslations("Compare");
  const { has, toggle, pending } = useCompare();
  const on = has(slug);
  const Icon = on ? Check : GitCompareArrows;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-busy={pending === slug}
      onClick={() => toggle(slug)}
      className={cn(
        "flex cursor-pointer items-center justify-center gap-1.5 font-semibold transition-colors duration-(--duration-fast) ease-out",
        looks[look],
        on
          ? "bg-ink text-surface"
          : "border border-line-control bg-surface text-ink hover:border-text-label max-md:border-transparent max-md:bg-soft",
        className,
      )}
    >
      <Icon className="size-4" strokeWidth={on ? 2.4 : 1.9} aria-hidden />
      {on ? t("comparing") : t("compare")}
    </button>
  );
}
