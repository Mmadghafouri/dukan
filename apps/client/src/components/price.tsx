"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** A price in cents. When it changes, the figure rolls to the new value. */
export function Price({ cents, className }: { cents: number; className?: string }) {
  const locale = useLocale() as Locale;
  const still = useReducedMotion();
  const value = useMotionValue(cents);
  // On the way to a whole-dollar price, show whole dollars, so cents do not flash in and out
  const step = cents % 100 ? 1 : 100;
  const text = useTransform(value, (v) => formatPrice(Math.round(v / step) * step, locale));

  useEffect(() => {
    const roll = animate(value, cents, { duration: still ? 0 : 0.25, ease: "easeOut" });
    return () => roll.stop();
  }, [value, cents, still]);

  return (
    <motion.bdi dir="ltr" className={cn("tabular-nums", className)}>
      {text}
    </motion.bdi>
  );
}
