"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** A whole number that rolls to its new value when it changes (vote counts, list sizes). */
export function Count({ value, className }: { value: number; className?: string }) {
  const locale = useLocale() as Locale;
  const still = useReducedMotion();
  const shown = useMotionValue(value);
  const text = useTransform(shown, (v) => formatNumber(Math.round(v), locale));

  useEffect(() => {
    const roll = animate(shown, value, { duration: still ? 0 : 0.25, ease: "easeOut" });
    return () => roll.stop();
  }, [shown, value, still]);

  return <motion.span className={cn("tabular-nums", className)}>{text}</motion.span>;
}
