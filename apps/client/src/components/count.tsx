"use client";

import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useLocale } from "next-intl";
import { useEffect, useLayoutEffect, useRef } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * A figure that counts up from `from` once, as soon as it is on the page (not when it scrolls into
 * view), then rolls to each new value (PRD, Motion). The server's HTML holds the real value, so
 * pages read right before scripts.
 */
export function useRolling(value: number, from = 0): MotionValue<number> {
  // Reduce Motion, and tests (jsdom runs no animations), show figures at once and only set them
  const still =
    useReducedMotion() || (typeof navigator !== "undefined" && /jsdom/.test(navigator.userAgent));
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
    if (still) return void shown.set(value);
    // Counted only once the count finishes, so a count cut short (React's dev double run) restarts
    const roll = animate(shown, value, {
      duration: counted.current ? 0.25 : 0.9,
      ease: "easeOut",
      onComplete: () => (counted.current = true),
    });
    return () => roll.stop();
  }, [shown, value, still]);

  return shown;
}

/**
 * A number that counts up when the page opens and rolls to its new value when it changes. Whole numbers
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
  const shown = useRolling(value);
  // As many decimals while rolling as at rest, so no extra digits flicker past
  const format = { maximumFractionDigits: options?.minimumFractionDigits ?? 0, ...options };
  const text = useTransform(shown, (v) => formatNumber(v, locale, format));
  return <motion.span className={cn("tabular-nums", className)}>{text}</motion.span>;
}
