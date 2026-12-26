"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * A price in cents. When it changes, the figure rolls to the new value; with `from`, it also rolls
 * up from that value when it first shows (the paid total on the result page).
 */
export function Price({
  cents,
  from,
  className,
}: {
  cents: number;
  from?: number;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  const still = useReducedMotion();
  const value = useMotionValue(still ? cents : (from ?? cents));
  const duration = from === undefined ? 0.25 : 0.9;
  // On the way to a whole-dollar price, show whole dollars, so cents do not flash in and out
  const step = cents % 100 ? 1 : 100;
  const text = useTransform(value, (v) => formatPrice(Math.round(v / step) * step, locale));

  useEffect(() => {
    const roll = animate(value, cents, { duration: still ? 0 : duration, ease: "easeOut" });
    return () => roll.stop();
  }, [value, cents, still, duration]);

  return (
    <motion.bdi dir="ltr" className={cn("tabular-nums", className)}>
      {text}
    </motion.bdi>
  );
}
