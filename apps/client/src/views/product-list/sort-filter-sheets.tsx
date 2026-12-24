"use client";

import { ArrowDownUp, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { ProductsPage } from "@/modules/catalog/use-catalog";
import { SORTS, type ListFilters } from "@/modules/catalog/use-list-filters";
import { Badge } from "@/ui/badge";
import { buttonVariants } from "@/ui/button";
import { Radio, RadioGroup } from "@/ui/radio";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/ui/sheet";
import { FilterPanel } from "@/widgets/filters/filter-panel";

const trigger =
  "flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-surface px-2.5 text-sm font-bold whitespace-nowrap";

/** Sort and Filters, side by side, each with its bottom sheet (M-Products, Sort and Filter). */
export function SortFilterSheets({
  list,
  data,
  applied,
  categories,
}: {
  list: ListFilters;
  data?: ProductsPage;
  /** How many filters are on. */
  applied: number;
  categories?: React.ReactNode;
}) {
  const t = useTranslations("ProductList");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const [sorting, setSorting] = useState(false);
  const { state, set, clear } = list;

  return (
    <div className="grid grid-cols-2 gap-2.5 lg:hidden">
      <Sheet open={sorting} onOpenChange={setSorting}>
        <SheetTrigger className={trigger}>
          <ArrowDownUp className="size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
          {t("sort")}
          <span className="truncate font-semibold text-text-label">{t(`sorts.${state.sort}`)}</span>
        </SheetTrigger>
        <SheetContent title={t("sortBy")}>
          <RadioGroup
            aria-label={t("sortBy")}
            value={state.sort}
            onValueChange={(sort) => {
              set({ sort });
              setSorting(false);
            }}
          >
            {SORTS.map((sort) => (
              <label
                key={sort}
                className="flex min-h-14 cursor-pointer items-center justify-between gap-3 border-b border-line-divider text-[15px] font-medium last:border-0 has-data-checked:font-bold"
              >
                {t(`sorts.${sort}`)}
                <Radio value={sort} />
              </label>
            ))}
          </RadioGroup>
        </SheetContent>
      </Sheet>
      <Sheet>
        <SheetTrigger className={trigger}>
          <SlidersHorizontal className="size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
          {t("filters")}
          {applied > 0 && <Badge tone="ink">{formatNumber(applied, locale)}</Badge>}
        </SheetTrigger>
        <SheetContent
          title={t("filters")}
          className="h-[88dvh] max-h-none"
          action={
            <button
              type="button"
              onClick={clear}
              className="h-11 cursor-pointer rounded-sm text-sm font-bold text-brand-text"
            >
              {ts("clearAll")}
            </button>
          }
          footer={
            <SheetClose className={cn(buttonVariants({ size: "52" }), "w-full text-[15px]")}>
              {data &&
                t("show", {
                  items: ts("items", { count: data.total, n: formatNumber(data.total, locale) }),
                })}
            </SheetClose>
          }
        >
          <div className="pt-2 pb-6">
            {data && <FilterPanel list={list} choices={data.filters} categories={categories} />}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
