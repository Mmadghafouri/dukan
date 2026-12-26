"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { useUnit } from "@/i18n/use-unit";
import { cn } from "@/lib/utils";
import type { ProductsPage } from "@/modules/catalog/use-catalog";
import { toggled, type ListFilters } from "@/modules/catalog/use-list-filters";
import { chipClass } from "@/ui/chip";

/** A filter that is on: a link when taking it off opens another list. */
type Applied = { key: string; label: React.ReactNode } & (
  { remove: () => void; href?: never } | { href: string; remove?: never }
);

const nameOf = (options: { value: string; label: string }[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;

/** The filters that are on, each with what takes it off. Their names come with the products. */
export function useApplied({ state, fixed, set }: ListFilters, choices?: ProductsPage["filters"]) {
  const t = useTranslations("ProductList");
  const tp = useTranslations("Product");
  const locale = useLocale() as Locale;
  const tl = useTranslations("Preset");
  const unitName = useUnit();
  const applied: Applied[] = [];
  if (!choices) return applied;

  const add = (key: string, label: React.ReactNode, change: Parameters<typeof set>[0]) =>
    applied.push({ key, label, remove: () => set(change) });
  const n = (value: number) => formatNumber(value, locale);

  // The page's own box, when not at its default
  if (fixed.preset === "deals" && state.minDiscount) {
    add("minDiscount", tl("percentUp", { n: n(state.minDiscount) }), { minDiscount: null });
  }
  if (fixed.preset === "best" && state.soldWithin === 30) {
    add("soldWithin", tl("soldMonth"), { soldWithin: null });
  }
  if (fixed.preset === "new" && state.addedWithin && state.addedWithin !== 30) {
    const label = tl(state.addedWithin === 1 ? "addedToday" : "addedWeek");
    add("addedWithin", label, { addedWithin: null });
  }
  /** "$150 to $900", or with one end only */
  const range = (hasMin: boolean, hasMax: boolean, min: React.ReactNode, max: React.ReactNode) =>
    t.rich(hasMin ? (hasMax ? "between" : "from") : "upTo", { min: () => min, max: () => max });

  if (state.category && !fixed.category) {
    add("category", nameOf(choices.category, state.category), { category: null });
  }
  for (const value of state.condition) {
    // The Used page is used products already; New does nothing there
    if (fixed.preset === "used" && (value === "used" || value === "new")) continue;
    const label =
      value === "new"
        ? tp("grades.new")
        : value === "used"
          ? t("used")
          : t("usedGrade", { grade: tp(`grades.${value}`) });
    add(`condition:${value}`, label, { condition: toggled(state.condition, value) });
  }
  if (!fixed.brand) {
    for (const value of state.brand) {
      add(`brand:${value}`, nameOf(choices.brand, value), { brand: toggled(state.brand, value) });
    }
  }
  const { minPriceCents: min, maxPriceCents: max } = state;
  if (min !== null || max !== null) {
    add(
      "price",
      range(min !== null, max !== null, <Price cents={min ?? 0} />, <Price cents={max ?? 0} />),
      { minPriceCents: null, maxPriceCents: null },
    );
  }
  for (const entry of state.field) {
    const field = choices.fields.find(({ key }) => entry.startsWith(`${key}:`));
    // A field of another category's type does nothing here
    if (!field) continue;
    const value = entry.slice(field.key.length + 1);
    const [low, high] = value.split("-");
    const number = (end?: string) => <bdi>{formatNumber(Number(end), locale)}</bdi>;
    const label = field.range ? (
      <>
        {field.label}: {range(!!low, !!high, number(low), number(high))}{" "}
        {field.unit && unitName(field.unit)}
      </>
    ) : (
      nameOf(field.options ?? [], value)
    );
    add(`field:${entry}`, label, { field: toggled(state.field, entry) });
  }
  if (!fixed.store) {
    for (const value of state.store) {
      add(`store:${value}`, nameOf(choices.store, value), { store: toggled(state.store, value) });
    }
  }
  if (state.rating) {
    const label = t("starsUp", { n: formatNumber(state.rating, locale), count: state.rating });
    add("rating", label, { rating: null });
  }
  if (state.inStock) add("inStock", t("inStock"), { inStock: null });
  if (state.discount && fixed.preset !== "deals") {
    add("discount", t("discount"), { discount: null });
  }
  return applied;
}

// Desktop: red-tint chips that wrap. Mobile: ink chips in a row that swipes to the screen's edges.
export function AppliedChips({ applied, onClear }: { applied: Applied[]; onClear: () => void }) {
  const t = useTranslations("ProductList");
  const ts = useTranslations("Search");
  const tl = useTranslations("Preset");
  if (!applied.length) return null;
  return (
    <div className="relative flex [scrollbar-width:none] items-center gap-2 max-lg:-mx-5 max-lg:snap-x max-lg:scroll-ps-5 max-lg:overflow-x-auto max-lg:px-5 max-lg:py-1 md:max-lg:-mx-8 md:max-lg:scroll-ps-8 md:max-lg:px-8 lg:flex-wrap">
      <span className="me-1 text-[13px] text-text-label max-lg:hidden">{t("applied")}</span>
      <AnimatePresence mode="popLayout" initial={false}>
        {applied.map(({ key, label, remove, href }) => {
          const look = cn(
            chipClass,
            "snap-start max-lg:border-ink max-lg:bg-ink max-lg:text-surface lg:border-error-border lg:bg-brand-tint lg:text-brand-deep lg:hover:border-brand",
          );
          const content = (
            <>
              <span className="sr-only">{t("removeFilter")}</span>
              <span>{label}</span>
              {href && <span className="sr-only">{tl("opensAll")}</span>}
              <X className="size-3" strokeWidth={2.5} aria-hidden />
            </>
          );
          return (
            <motion.span
              key={key}
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex snap-start"
            >
              {href ? (
                <Link href={href} className={look}>
                  {content}
                </Link>
              ) : (
                <button type="button" onClick={remove} className={look}>
                  {content}
                </button>
              )}
            </motion.span>
          );
        })}
      </AnimatePresence>
      {/* Only the preset's link is on: nothing to clear */}
      {applied.some(({ remove }) => remove) && (
        <button
          type="button"
          onClick={onClear}
          className={cn(
            chipClass,
            "border-transparent bg-transparent font-semibold text-brand-text hover:border-transparent hover:text-brand-deep",
          )}
        >
          {ts("clearAll")}
        </button>
      )}
    </div>
  );
}
