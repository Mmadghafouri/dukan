"use client";

import { Check, GitCompareArrows } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useCompare } from "./use-compare";

/**
 * Adds the product to the compare tray, or takes it out (A · Adding products). `icon`: the round
 * button under the card picture's heart; `button`: the wide one under the buy box.
 */
export function CompareButton({
  slug,
  look,
  className,
}: {
  slug: string;
  look: "icon" | "button";
  className?: string;
}) {
  const t = useTranslations("Compare");
  const { has, toggle, pending } = useCompare();
  const on = has(slug);
  const label = on ? t("comparing") : t("compare");

  if (look === "icon") {
    // Drawn like FavoriteHeart: a 32 px circle in a 44 px target, placed right under it
    return (
      <button
        type="button"
        aria-pressed={on}
        aria-busy={pending === slug}
        aria-label={label}
        onClick={() => toggle(slug)}
        className={cn(
          "group/compare pointer-events-auto absolute end-1 top-11 flex size-11 cursor-pointer items-center justify-center rounded-full focus-visible:shadow-none max-md:end-0.5 max-md:top-10.5",
          className,
        )}
      >
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-full transition-colors duration-(--duration-fast) ease-out group-focus-visible/compare:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)]",
            on
              ? "bg-ink text-surface"
              : "bg-surface text-text-body group-hover/compare:bg-soft group-hover/compare:text-ink",
          )}
        >
          <GitCompareArrows className="size-4" strokeWidth={1.9} aria-hidden />
        </span>
      </button>
    );
  }

  const Icon = on ? Check : GitCompareArrows;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-busy={pending === slug}
      onClick={() => toggle(slug)}
      className={cn(
        "flex h-11.5 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition-colors duration-(--duration-fast) ease-out max-md:rounded-lg",
        on
          ? "bg-ink text-surface"
          : "border border-line-control bg-surface text-ink hover:border-text-label max-md:border-transparent max-md:bg-soft",
        className,
      )}
    >
      <Icon className="size-4" strokeWidth={on ? 2.4 : 1.9} aria-hidden />
      {label}
    </button>
  );
}
