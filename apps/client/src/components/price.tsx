"use client";

import { motion, useTransform } from "motion/react";
import { useLocale } from "next-intl";
import { formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useRolling } from "./count";

/**
 * A price in cents. It counts up from `from` (0 unless given) the first time it scrolls into view,
 * and rolls to each new value when it changes.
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
  const [ref, value] = useRolling(cents, from);
  // On the way to a whole-dollar price, show whole dollars, so cents do not flash in and out
  const step = cents % 100 ? 1 : 100;
  const text = useTransform(value, (v) => formatPrice(Math.round(v / step) * step, locale));

  return (
    <motion.bdi ref={ref} dir="ltr" className={cn("tabular-nums", className)}>
      {text}
    </motion.bdi>
  );
}
