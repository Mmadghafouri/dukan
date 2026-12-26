"use client";

import { Search, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber, formatPrice } from "@/i18n/format";
import { useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { useUnit } from "@/i18n/use-unit";
import { useSmallScreen } from "@/lib/use-small-screen";
import { cn } from "@/lib/utils";
import type { ProductsPage } from "@/modules/catalog/use-catalog";
import { GRADES, toggled, type ListFilters } from "@/modules/catalog/use-list-filters";
import { Checkbox } from "@/ui/checkbox";
import { Chip } from "@/ui/chip";
import { Segmented } from "@/ui/segmented";
import { Switch } from "@/ui/switch";
import { CategoryLinks } from "./category-links";
import { FilterBox } from "./filter-box";
import { FilterRange } from "./filter-range";
import { PresetBox } from "./preset-filter";

type Field = ProductsPage["filters"]["fields"][number];

const chips = "flex flex-wrap gap-2 lg:gap-1.5";
const row =
  "flex min-w-0 cursor-pointer items-center gap-2.5 text-[13.5px] text-text-body max-lg:min-h-13 max-lg:gap-3 max-lg:border-b max-lg:border-line-divider max-lg:text-[15px] max-lg:font-semibold max-lg:text-ink max-lg:last:border-0";

/**
 * Every filter of a product list: a column of boxes on desktop (A v2 · Product list), plain
 * sections in the mobile Filter sheet. The API says which choices there are.
 */
export function FilterPanel({
  list,
  data,
  categories = <CategoryLinks list={list} counts={data.filters.category} />,
}: {
  list: ListFilters;
  data: ProductsPage;
  /** In place of the category tree. */
  categories?: React.ReactNode;
}) {
  const t = useTranslations("ProductList");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const tl = useTranslations("Preset");
  const { state, fixed, set } = list;
  const { minPriceCents, maxPriceCents } = state;
  const choices = data.filters;
  // The mobile sheet opens on Condition
  const small = useSmallScreen();
  const used = fixed.preset === "used";
  const deals = fixed.preset === "deals";

  return (
    <div className="flex flex-col gap-7 lg:gap-3">
      <PresetBox list={list} data={data} />
      {used && <ConditionFilter list={list} counts={choices.condition} />}
      {!small && categories}
      {!used && <ConditionFilter list={list} />}
      {!fixed.brand && choices.brand.length > 0 && (
        <Options
          title={t("brand")}
          searchLabel={t("searchBrands")}
          options={choices.brand}
          picked={state.brand}
          onToggle={(value) => set({ brand: toggled(state.brand, value) })}
        />
      )}
      {choices.price && (
        <FilterRange
          title={t("price")}
          min={Math.floor(choices.price.min / 100)}
          max={Math.ceil(choices.price.max / 100)}
          step={1}
          from={minPriceCents === null ? undefined : minPriceCents / 100}
          to={maxPriceCents === null ? undefined : maxPriceCents / 100}
          format={(dollars) => formatPrice(dollars * 100, locale)}
          onChange={(from, to) =>
            set({
              minPriceCents: from === undefined ? null : Math.round(from * 100),
              maxPriceCents: to === undefined ? null : Math.round(to * 100),
            })
          }
        />
      )}
      {choices.fields.map((field) => (
        <FieldFilter key={field.key} field={field} list={list} />
      ))}
      {!fixed.store && choices.store.length > 0 && (
        <Options
          title={ts("sellers")}
          options={choices.store}
          picked={state.store}
          onToggle={(value) => set({ store: toggled(state.store, value) })}
        />
      )}
      <FilterBox title={t("rating")}>
        <div className={chips}>
          {([null, 4, 3] as const).map((stars) => (
            <Chip
              key={stars}
              pressed={state.rating === stars}
              onClick={() => set({ rating: stars })}
              aria-label={
                stars ? t("starsUp", { n: formatNumber(stars, locale), count: stars }) : undefined
              }
            >
              {stars ? (
                <>
                  <Star className="size-3.5 fill-amber text-amber" aria-hidden />
                  <bdi dir="ltr">{formatNumber(stars, locale)}+</bdi>
                </>
              ) : (
                t("any")
              )}
            </Chip>
          ))}
        </div>
      </FilterBox>
      <FilterBox title={t("availability")}>
        <div className="flex flex-col gap-3 max-lg:gap-0">
          <Toggle
            label={t("inStock")}
            checked={state.inStock !== null}
            onChange={(on) => set({ inStock: on ? "true" : null })}
          />
          <Toggle
            label={t("discount")}
            note={deals ? tl("thisPage") : undefined}
            disabled={deals}
            checked={deals || state.discount !== null}
            onChange={(on) => set({ discount: on ? "true" : null })}
          />
        </div>
        {deals && <p className="text-xs leading-relaxed text-text-label">{tl("dealsNote")}</p>}
      </FilterBox>
      {small && categories}
    </div>
  );
}

/**
 * All, new or used; a ticked grade shows used products in that state only. On the Used page, with
 * `counts`, Used stays on: All and New open all products, and the grades show their counts.
 */
function ConditionFilter({
  list: { state, set, exitHref },
  counts,
}: {
  list: ListFilters;
  counts?: ProductsPage["filters"]["condition"];
}) {
  const t = useTranslations("ProductList");
  const tp = useTranslations("Product");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { condition } = state;
  const isNew = condition.includes("new");
  const isUsed = condition.some((c) => c !== "new");
  const toggleGrade = (grade: (typeof GRADES)[number]) => {
    const grades = toggled(
      GRADES.filter((g) => condition.includes(g)),
      grade,
    );
    // Without its last grade, the list stays on used products
    set({ condition: grades.length ? grades : ["used"] });
  };

  return (
    <FilterBox title={t("condition")}>
      <Segmented
        aria-label={t("condition")}
        options={[
          { value: "all", label: t("all") },
          { value: "new", label: tp("grades.new") },
          { value: "used", label: t("used") },
        ]}
        value={counts ? "used" : isNew === isUsed ? "all" : isNew ? "new" : "used"}
        onValueChange={(value) =>
          counts
            ? router.push(exitHref(value === "new" ? { condition: ["new"] } : {}))
            : set({ condition: value === "all" ? [] : [value as "new" | "used"] })
        }
      />
      <div className="flex flex-col gap-3 max-lg:gap-0">
        {GRADES.map((grade) => (
          <label key={grade} className={row}>
            <Checkbox
              checked={condition.includes(grade)}
              onCheckedChange={() => toggleGrade(grade)}
            />
            <span className="min-w-0 flex-1">
              {t("usedGrade", { grade: tp(`grades.${grade}`) })}
            </span>
            {counts && (
              <span className="text-xs font-normal text-text-label tabular-nums max-lg:text-[13px]">
                {formatNumber(counts.find((c) => c.value === grade)?.count ?? 0, locale)}
              </span>
            )}
          </label>
        ))}
      </div>
    </FilterBox>
  );
}

/** A filter of the category's product type: a slider for numbers, dots for colour, else chips. */
function FieldFilter({
  field: { key, label, unit, options = [], range },
  list: { state, set },
}: {
  field: Field;
  list: ListFilters;
}) {
  const locale = useLocale() as Locale;
  const unitName = useUnit();
  const own = state.field.filter((entry) => entry.startsWith(`${key}:`));

  if (range) {
    const others = state.field.filter((entry) => !own.includes(entry));
    const [from, to] = (own[0]?.slice(key.length + 1) ?? "")
      .split("-")
      .map((end) => (end && !Number.isNaN(Number(end)) ? Number(end) : undefined));
    return (
      <FilterRange
        title={unit ? `${label} (${unitName(unit)})` : label}
        min={range.min}
        max={range.max}
        step={Number.isInteger(range.min) && Number.isInteger(range.max) ? 1 : 0.1}
        from={from}
        to={to}
        format={(value) => formatNumber(value, locale)}
        onChange={(low, high) =>
          set({
            field:
              low === undefined && high === undefined
                ? others
                : [...others, `${key}:${low ?? ""}-${high ?? ""}`],
          })
        }
      />
    );
  }

  return (
    <FilterBox title={label}>
      <div className={chips}>
        {options.map((option) => {
          const entry = `${key}:${option.value}`;
          const on = own.includes(entry);
          const pick = () => set({ field: toggled(state.field, entry) });
          return key === "colour" ? (
            <button
              key={entry}
              type="button"
              aria-pressed={on}
              aria-label={option.label}
              title={option.label}
              onClick={pick}
              // A colour the design has no dot for shows grey
              style={{
                background: `var(--color-swatch-${option.value.replaceAll("_", "-")}, var(--color-soft))`,
              }}
              className={cn(
                "m-0.5 size-7.5 cursor-pointer rounded-full transition-shadow duration-(--duration-fast) max-lg:size-9",
                on
                  ? "shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-brand)]"
                  : "shadow-[inset_0_0_0_1px_rgb(15_17_21/0.12)]",
              )}
            />
          ) : (
            <Chip key={entry} pressed={on} onClick={pick} className="max-w-full">
              <span className="truncate">{option.label}</span>
            </Chip>
          );
        })}
      </div>
    </FilterBox>
  );
}

// A long list shows this many until See all; no inner scroll, which hid brands (B15) and
// trapped flicks inside the mobile filter sheet (B23)
const FIRST = 6;

/** Tick boxes with counts. A long list folds after six and, with a `searchLabel`, can be searched. */
function Options({
  title,
  searchLabel,
  options,
  picked,
  onToggle,
}: {
  title: string;
  searchLabel?: string;
  options: { value: string; label: string; count: number }[];
  picked: string[];
  onToggle: (value: string) => void;
}) {
  const t = useTranslations("ProductList");
  const tc = useTranslations("CategoriesTab");
  const tp = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  const [words, setWords] = useState("");
  const [all, setAll] = useState(false);
  const found = options.filter(({ label }) =>
    label.toLowerCase().includes(words.trim().toLowerCase()),
  );
  // Picked ones always show, even past the fold
  const folds = !words.trim() && found.length > FIRST + 1;
  const shown =
    folds && !all ? found.filter(({ value }, i) => i < FIRST || picked.includes(value)) : found;

  return (
    <FilterBox
      title={title}
      note={
        picked.length > 0 ? t("selected", { n: formatNumber(picked.length, locale) }) : undefined
      }
    >
      {searchLabel && options.length > 6 && (
        <label className="flex h-9 cursor-text items-center gap-2 rounded-[8px] bg-soft px-2.5 focus-within:shadow-[0_0_0_2px_var(--color-ink)] max-lg:h-11 max-lg:rounded-lg max-lg:px-3.5">
          <Search className="size-3.5 flex-none text-text-label" strokeWidth={2} aria-hidden />
          <input
            value={words}
            onChange={(e) => setWords(e.target.value)}
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-text-label max-lg:text-base"
          />
        </label>
      )}
      {/* The padding keeps focus rings inside the scrolling list */}
      <div className="-m-1 flex flex-col gap-3 p-1 max-lg:gap-0">
        {shown.map(({ value, label, count }) => (
          <label key={value} className={cn(row, "flex-none")}>
            <Checkbox checked={picked.includes(value)} onCheckedChange={() => onToggle(value)} />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <span className="text-xs font-normal text-text-label tabular-nums max-lg:text-[13px]">
              {formatNumber(count, locale)}
            </span>
          </label>
        ))}
        {shown.length === 0 && <p className="text-[13px] text-text-label">{t("noBrand")}</p>}
      </div>
      {folds && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="flex min-h-9 cursor-pointer items-center self-start text-[13px] font-bold text-ink underline-offset-2 hover:underline max-lg:min-h-11"
        >
          {all ? tp("fewerSpecs") : `${tc("seeAll")} (${formatNumber(found.length, locale)})`}
        </button>
      )}
    </FilterBox>
  );
}

function Toggle({
  label,
  note,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  /** Beside the label, as "this page". */
  note?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const Control = useSmallScreen() ? Switch : Checkbox;
  return (
    <label className={cn(row, "justify-between", disabled && "cursor-default")}>
      <span className="flex min-w-0 items-baseline gap-2">
        {label}
        {note && <span className="text-xs font-normal text-text-label">{note}</span>}
      </span>
      <Control checked={checked} disabled={disabled} onCheckedChange={(on) => onChange(on)} />
    </label>
  );
}
