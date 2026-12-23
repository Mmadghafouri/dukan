"use client";

import { motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** The red count on the cart icon; pops once each time the count changes (PRD, Motion). */
export function CartCount({ count, className }: { count: number; className?: string }) {
  const locale = useLocale() as Locale;
  const still = useReducedMotion();
  if (count < 1) return null;
  return (
    <motion.span
      // A new key replays the pop
      key={count}
      aria-hidden
      initial={still ? false : { scale: 1 }}
      animate={still ? undefined : { scale: [1, 1.4, 1] }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn(
        "absolute flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand px-1.25 text-[10.5px] font-extrabold text-surface tabular-nums shadow-[0_0_0_2px_var(--color-surface)]",
        className,
      )}
    >
      {formatNumber(count, locale)}
    </motion.span>
  );
}
