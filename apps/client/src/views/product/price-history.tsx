"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { usePriceHistory } from "@/modules/catalog/use-catalog";
import { cn } from "@/lib/utils";

type History = NonNullable<ReturnType<typeof usePriceHistory>["data"]>;
type Key = "newCents" | "usedCents";

const SERIES = [
  {
    key: "newCents",
    summary: "new",
    label: "bestNew",
    line: "stroke-ink",
    dot: "fill-ink",
    swatch: "bg-ink",
  },
  {
    key: "usedCents",
    summary: "used",
    label: "bestUsed",
    line: "stroke-brand",
    dot: "fill-brand",
    swatch: "bg-brand",
  },
] as const;

// The frames' two charts: desktop with price labels and dots, mobile bare
const WIDE = { w: 760, h: 236, x0: 64, x1: 704, y0: 20, y1: 200, ticks: 4 };
const NARROW = { w: 318, h: 124, x0: 12, x1: 306, y0: 12, y1: 104, ticks: 3 };
type Frame = typeof WIDE;

/** Whole-dollar gridlines, 1, 1.5, 2, 2.5 or 5 times a power of ten apart, that hold every price. */
export function priceScale(cents: number[], intervals: number) {
  const min = Math.min(...cents);
  const max = Math.max(...cents);
  for (let power = 100; ; power *= 10) {
    for (const m of [1, 1.5, 2, 2.5, 5]) {
      const step = m * power;
      const low = Math.floor(min / step) * step;
      if (low + intervals * step >= max) return { low, step };
    }
  }
}

/** The product's price history, or undefined while it loads or when one price held all along. */
export function usePriceChart(slug: string) {
  const { data } = usePriceHistory(slug);
  const moved = SERIES.some(({ summary }) => {
    const s = data?.[summary];
    return s && s.lowestCents !== s.highestCents;
  });
  return moved ? data : undefined;
}

/** The best new and used price over six months, as A v2 · Product page and M-Product draw it. */
export function PriceHistory({ history }: { history: History }) {
  const t = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  const price = (cents: number) => formatPrice(cents, locale);
  const shown = SERIES.filter(({ summary }) => history[summary]);

  const changeOf = (key: Key) => {
    const values = history.points.flatMap((p) => p[key] ?? []);
    const current = history[key === "newCents" ? "new" : "used"]?.currentCents;
    if (current == null || !values.length) return undefined;
    const diff = current - values[0]!;
    return {
      diff,
      text: t("priceChange", {
        dir: diff < 0 ? "down" : diff > 0 ? "up" : "same",
        amount: price(Math.abs(diff)),
      }),
    };
  };
  const newChange = changeOf("newCents");
  const usedChange = changeOf("usedCents");
  const summary =
    newChange && usedChange
      ? t("historyBoth", { new: newChange.text, used: usedChange.text })
      : newChange
        ? t("historyNew", { new: newChange.text })
        : usedChange
          ? t("historyUsed", { used: usedChange.text })
          : "";

  return (
    <section
      id="price"
      aria-labelledby="price-title"
      className="flex scroll-mt-20 flex-col gap-3 rounded-3xl bg-surface p-4 md:scroll-mt-16 md:gap-3.5 md:rounded-[16px] md:border md:border-line-card md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="price-title" className="text-base font-extrabold md:text-lg">
          {t("priceHistory")}
        </h2>
        <span className="text-[12.5px] text-text-label md:hidden">{t("lastMonths")}</span>
        <div className="flex gap-4 text-[13px] text-text-body max-md:hidden">
          {shown.map(({ key, label, swatch }) => (
            <span key={key} className="flex items-center gap-1.5">
              <span className={cn("h-0.75 w-3.5 rounded-xs", swatch)} />
              {t(label)}
            </span>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-text-label max-md:hidden">
        {t("lastMonths")}. {summary}
      </p>

      <div className="grid grid-cols-2 gap-2 md:hidden">
        {shown.map(({ key, summary: which, label, swatch }) => {
          const current = history[which]?.currentCents;
          const change = key === "newCents" ? newChange : usedChange;
          return (
            <span key={key} className="flex flex-col rounded-[14px] bg-page px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-[12.5px] text-text-label">
                <span className={cn("h-0.75 w-2.5 rounded-xs", swatch)} />
                {t(label)}
              </span>
              <span className="flex flex-wrap items-baseline gap-x-1">
                <b className="text-[17px] tabular-nums">
                  {current == null ? (
                    t("historyNone")
                  ) : (
                    <bdi dir="ltr">
                      <Price cents={current} />
                    </bdi>
                  )}
                </b>
                {change && (
                  <span
                    className={cn(
                      "text-xs font-bold",
                      change.diff < 0
                        ? "text-success-text"
                        : change.diff > 0
                          ? "text-brand-deep"
                          : "text-text-label",
                    )}
                  >
                    {change.text}
                  </span>
                )}
              </span>
            </span>
          );
        })}
      </div>

      <Chart history={history} frame={WIDE} label={summary} className="max-w-225 max-md:hidden" />
      <Chart history={history} frame={NARROW} label={summary} className="md:hidden" />
      <p className="text-[12.5px] text-text-label md:hidden">{summary}</p>
    </section>
  );
}

function Chart({
  history,
  frame: f,
  label,
  className,
}: {
  history: History;
  frame: Frame;
  label: string;
  className?: string;
}) {
  const t = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  const wide = f === WIDE;
  const { points } = history;

  const all = points.flatMap((p) => [p.newCents ?? [], p.usedCents ?? []].flat());
  const { low, step } = priceScale(all, f.ticks - 1);
  const ticks = Array.from({ length: f.ticks }, (_, i) => low + i * step);
  const y = (cents: number) => f.y1 - ((cents - low) / ((f.ticks - 1) * step)) * (f.y1 - f.y0);

  const start = Date.parse(points[0]!.at);
  const [now] = useState(Date.now);
  const end = Math.max(now, Date.parse(points.at(-1)!.at));
  const x = (at: number) => f.x0 + ((at - start) / (end - start || 1)) * (f.x1 - f.x0);

  // The 1st of each month in the window
  const months: number[] = [];
  const first = new Date(start);
  for (let m = first.getUTCMonth() + (first.getUTCDate() > 1 ? 1 : 0); ; m++) {
    const at = Date.UTC(first.getUTCFullYear(), m);
    if (at > end) break;
    months.push(at);
  }
  // Kurdish dates are all numbers, so its months are numbered
  const monthName = (at: number) =>
    locale === "ckb"
      ? formatNumber(new Date(at).getUTCMonth() + 1, locale)
      : formatDate(new Date(at), locale, { month: "short" });

  return (
    <svg
      viewBox={`0 0 ${f.w} ${f.h}`}
      role="img"
      aria-label={`${t("priceHistory")}: ${label}`}
      // text-anchor start and end follow the direction; the axis runs left to right in every language
      className={cn("h-auto w-full overflow-visible [direction:ltr]", className)}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={wide ? f.x0 - 8 : 0}
            x2={wide ? f.x1 + 8 : f.w}
            y1={y(tick)}
            y2={y(tick)}
            className={wide ? "stroke-line-card" : "stroke-line-divider"}
          />
          {wide && (
            <text
              x={f.x0 - 20}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize={12}
              className="fill-text-label"
            >
              {formatPrice(tick, locale)}
            </text>
          )}
        </g>
      ))}
      {months.map((at) => (
        <text
          key={at}
          x={x(at)}
          y={f.h - (wide ? 10 : 3)}
          textAnchor="middle"
          fontSize={wide ? 12 : 10.5}
          className="fill-text-label"
        >
          {monthName(at)}
        </text>
      ))}
      {SERIES.map(({ key, line, dot }) => {
        // Runs of points with a price; a gap while none was in stock
        const runs: { at: number; cents: number }[][] = [];
        points.forEach((p, i) => {
          const cents = p[key];
          if (cents == null) return;
          const point = { at: Date.parse(p.at), cents };
          if (i && points[i - 1]![key] != null) runs.at(-1)!.push(point);
          else runs.push([point]);
        });
        const lastCents = points.at(-1)![key];
        const lastRun = runs.at(-1);
        // The price today holds until now
        if (lastCents != null && lastRun) lastRun.push({ at: end, cents: lastCents });
        return (
          <g key={key}>
            {runs.map((run) => (
              <polyline
                key={run[0]!.at}
                points={run.map((p) => `${x(p.at)},${y(p.cents)}`).join(" ")}
                fill="none"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                className={line}
              />
            ))}
            {wide &&
              points.map((p) =>
                p[key] == null ? null : (
                  <circle
                    key={p.at}
                    cx={x(Date.parse(p.at))}
                    cy={y(p[key])}
                    r={4.5}
                    strokeWidth={2}
                    className={cn("stroke-surface", dot)}
                  >
                    <title>
                      {t("pricePoint", {
                        used: String(key === "usedCents"),
                        date: formatDate(p.at, locale),
                        price: formatPrice(p[key], locale),
                      })}
                    </title>
                  </circle>
                ),
              )}
            {wide && lastCents != null && (
              <text
                x={x(end) + 16}
                y={y(lastCents) + 4}
                fontSize={13}
                fontWeight={700}
                className="fill-ink"
              >
                {formatPrice(lastCents, locale)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
