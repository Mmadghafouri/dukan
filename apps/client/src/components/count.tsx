"use client";

import {
  animate,
  motion,
  inView,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useLocale } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * A figure that counts up from `from` the first time it scrolls into view, then rolls to each new
 * value (PRD, Motion). The server's HTML holds the real value, so pages read right before scripts.
 */
export function useRolling(
  value: number,
  from = 0,
): [React.RefObject<HTMLElement | null>, MotionValue<number>] {
  const ref = useRef<HTMLElement>(null);
  // Without IntersectionObserver (very old browsers, tests) figures show at once and only roll
  const still = useReducedMotion() || typeof IntersectionObserver === "undefined";
  const [seen, setSeen] = useState(false);
  const shown = useMotionValue(value);
  const counted = useRef(false);
  const reset = useRef(false);

  // Before the first paint, so the real value never flashes ahead of the count. Once only: later
  // changes roll from the figure on screen.
  useLayoutEffect(() => {
    if (reset.current || still) return;
    reset.current = true;
    shown.set(from);
  }, [shown, from, still]);

  useEffect(() => {
    if (still || seen || !ref.current) return;
    return inView(ref.current, () => setSeen(true));
  }, [still, seen]);

  useEffect(() => {
    if (still) return void shown.set(value);
    if (!seen) return;
    const first = !counted.current;
    counted.current = true;
    const roll = animate(shown, value, { duration: first ? 0.9 : 0.25, ease: "easeOut" });
    return () => roll.stop();
  }, [shown, value, still, seen]);

  return [ref, shown];
}

/**
 * A number that counts up when it shows and rolls to its new value when it changes. Whole numbers
 * unless `options` asks for decimals (a 4.6 rating) or a percent (0.15 shows 15%).
 */
export function Count({
  value,
  options,
  className,
}: {
  value: number;
  options?: Intl.NumberFormatOptions;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  const [ref, shown] = useRolling(value);
  // As many decimals while rolling as at rest, so no extra digits flicker past
  const format = { maximumFractionDigits: options?.minimumFractionDigits ?? 0, ...options };
  const text = useTransform(shown, (v) => formatNumber(v, locale, format));
  return (
    <motion.span ref={ref} className={cn("tabular-nums", className)}>
      {text}
    </motion.span>
  );
}
