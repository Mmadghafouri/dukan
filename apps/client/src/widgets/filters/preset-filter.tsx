"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { ProductsPage } from "@/modules/catalog/use-catalog";
import type { ListFilters } from "@/modules/catalog/use-list-filters";
import { ADDED_WINDOWS, DISCOUNT_STEPS, GRADES, SOLD_WINDOWS } from "@/modules/catalog/presets";
import { Chip } from "@/ui/chip";
import { Radio, RadioGroup } from "@/ui/radio";
import { FilterBox } from "./filter-box";

type Option = { value: string; label: string; note?: string; count?: number };

const countOf = (counts: { value: string; count: number }[] | undefined, value: string) =>
  counts?.find((c) => c.value === value)?.count;

/** The choices of a preset page's own filter (A v3 frames), or nothing on other lists. */
function usePresetChoices({ state, fixed, set }: ListFilters, data?: ProductsPage) {
  const t = useTranslations("Preset");
  const tp = useTranslations("Product");
  const tl = useTranslations("ProductList");
  const locale = useLocale() as Locale;
  const f = data?.filters;

  switch (fixed.preset) {
    case "deals":
      return {
        title: t("discountBox"),
        picked: String(state.minDiscount ?? "any"),
        options: [
          // The API counts the steps only; with no step picked, every product on the page counts
          {
            value: "any",
            label: t("anyDiscount"),
            count: state.minDiscount ? undefined : data?.total,
          },
          ...DISCOUNT_STEPS.map((step) => ({
            value: String(step),
            label: t("percentUp", { n: formatNumber(step, locale) }),
            count: countOf(f?.minDiscount, String(step)),
          })),
        ] as Option[],
        pick: (value: string) =>
          set({ minDiscount: value === "any" ? null : (Number(value) as 10 | 20 | 25) }),
      };
    case "best":
      return {
        title: t("soldBox"),
        picked: String(state.soldWithin ?? 7),
        options: SOLD_WINDOWS.map((days) => ({
          value: String(days),
          label: t(days === 7 ? "thisWeek" : "thisMonth"),
          note: t(days === 7 ? "last7" : "last30"),
          count: countOf(f?.soldWithin, String(days)),
        })) as Option[],
        pick: (value: string) => set({ soldWithin: Number(value) as 7 | 30 }),
      };
    case "new":
      return {
        title: t("addedBox"),
        picked: String(state.addedWithin ?? 30),
        options: ADDED_WINDOWS.map((days) => ({
          value: String(days),
          label: t(days === 1 ? "today" : days === 7 ? "thisWeek" : "thisMonth"),
          count: countOf(f?.addedWithin, String(days)),
        })) as Option[],
        pick: (value: string) => set({ addedWithin: Number(value) as 1 | 7 | 30 }),
      };
    case "used": {
      const grades = GRADES.filter((g) => state.condition.includes(g));
      return {
        title: tl("condition"),
        picked: grades.length === 1 ? grades[0]! : "any",
        options: [
          { value: "any", label: t("allGrades") },
          ...GRADES.map((grade) => ({ value: grade, label: tp(`grades.${grade}`) })),
        ] as Option[],
        pick: (value: string) =>
          set({ condition: value === "any" ? null : [value as (typeof GRADES)[number]] }),
      };
    }
  }
}

/** The page's own box, first in the filter column: one choice, with how many each shows. */
export function PresetBox({ list, data }: { list: ListFilters; data: ProductsPage }) {
  const locale = useLocale() as Locale;
  const choices = usePresetChoices(list, data);
  // Used has the Condition box in its place
  if (!choices || list.fixed.preset === "used") return null;
  return (
    <FilterBox title={choices.title}>
      <RadioGroup
        aria-label={choices.title}
        value={choices.picked}
        onValueChange={(value) => choices.pick(value as string)}
        className="-mx-2 flex flex-col gap-0.5 max-lg:mx-0 max-lg:gap-0"
      >
        {choices.options.map(({ value, label, note, count }) => (
          <label
            key={value}
            className={cn(
              "flex min-h-9 cursor-pointer items-start gap-2.5 rounded-[8px] px-2 py-1.75 text-[13.5px] text-text-body transition-colors duration-(--duration-fast) max-lg:min-h-13 max-lg:items-center max-lg:rounded-none max-lg:border-b max-lg:border-line-divider max-lg:px-0 max-lg:text-[15px] max-lg:font-semibold max-lg:text-ink max-lg:last:border-0",
              value === choices.picked && "font-bold text-ink lg:bg-soft",
            )}
          >
            <Radio value={value} className="mt-px max-lg:mt-0" />
            <span className="flex min-w-0 flex-1 flex-col">
              {label}
              {note && <span className="text-xs font-normal text-text-label">{note}</span>}
            </span>
            {count !== undefined && (
              <span className="text-xs font-medium text-text-label tabular-nums max-lg:text-[13px]">
                {formatNumber(count, locale)}
              </span>
            )}
          </label>
        ))}
      </RadioGroup>
    </FilterBox>
  );
}

/** The same choices on small screens: a row of chips under the title that swipes. */
export function PresetChips({ list, data }: { list: ListFilters; data?: ProductsPage }) {
  const choices = usePresetChoices(list, data);
  if (!choices) return null;
  return (
    <div
      role="group"
      aria-label={choices.title}
      className="-mx-5 flex snap-x scroll-ps-5 [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-1 md:-mx-8 md:scroll-ps-8 md:px-8 lg:hidden"
    >
      {choices.options.map(({ value, label }) => (
        <Chip
          key={value}
          pressed={value === choices.picked}
          onClick={() => choices.pick(value)}
          className="snap-start"
        >
          {label}
        </Chip>
      ))}
    </div>
  );
}
