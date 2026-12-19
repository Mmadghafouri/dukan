"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { parseNumber } from "@/i18n/format";
import { RangeSlider } from "@/ui/slider";
import { FilterBox } from "./filter-box";

/** A slider with Min and Max boxes. An end left at its limit is not a filter. */
export function FilterRange({
  title,
  min,
  max,
  step,
  from,
  to,
  format,
  onChange,
}: {
  title: string;
  min: number;
  max: number;
  step: number;
  from?: number;
  to?: number;
  format: (value: number) => string;
  onChange: (from: number | undefined, to: number | undefined) => void;
}) {
  const t = useTranslations("ProductList");
  // Where the thumbs are during a drag; the list changes once they are let go
  const [drag, setDrag] = useState<number[]>();
  if (min >= max) return null;

  const within = (value: number) => Math.min(max, Math.max(min, value));
  const [low = min, high = max] = drag ?? [within(from ?? min), within(to ?? max)];

  // An end that did not move keeps its filter, even one past what the other filters leave
  const commitLow = (value: number) =>
    onChange(value > min ? Math.min(value, high) : undefined, to);
  const commitHigh = (value: number) =>
    onChange(from, value < max ? Math.max(value, low) : undefined);
  const box = (label: string, value: number, limit: number, pick: (typed: number) => void) => (
    <label className="min-w-0 flex-1 text-[11.5px] text-text-label max-lg:flex max-lg:h-13 max-lg:flex-col max-lg:justify-center max-lg:rounded-lg max-lg:border max-lg:border-line-control max-lg:px-3.5 max-lg:focus-within:border-ink">
      {label}
      <input
        // Starts again from the new value when the slider or a chip changes it
        key={value}
        defaultValue={format(value)}
        dir="ltr"
        inputMode="decimal"
        aria-label={`${title}, ${label}`}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={(e) => {
          if (e.target.value === format(value)) return;
          const typed = parseNumber(e.target.value) ?? limit;
          e.target.value = format(value);
          if (typed !== value) pick(typed);
        }}
        className="block w-full text-ink tabular-nums outline-none max-lg:text-base max-lg:font-bold lg:mt-1 lg:h-9 lg:rounded-[8px] lg:border lg:border-line-control lg:px-2.5 lg:text-[13px] lg:focus-visible:border-ink rtl:text-right"
      />
    </label>
  );

  return (
    <FilterBox title={title}>
      <RangeSlider
        labels={[`${title}, ${t("min")}`, `${title}, ${t("max")}`]}
        min={min}
        max={max}
        step={step}
        value={[low, high]}
        format={format}
        onValueChange={setDrag}
        onValueCommitted={([a = min, b = max]) => {
          setDrag(undefined);
          // Both thumbs never move at once
          if (a !== within(from ?? min)) commitLow(a);
          else if (b !== within(to ?? max)) commitHigh(b);
        }}
      />
      <div className="flex gap-2">
        {box(t("min"), drag ? low : (from ?? min), min, commitLow)}
        {box(t("max"), drag ? high : (to ?? max), max, commitHigh)}
      </div>
    </FilterBox>
  );
}
