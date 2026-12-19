"use client";

import { ChevronLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { useCategories } from "@/modules/catalog/use-catalog";
import type { ListFilters } from "@/modules/catalog/use-list-filters";
import { filterBox } from "./filter-box";

type Category = components["schemas"]["Category"];

/** The categories from the department down to this one; empty when no category has the slug. */
export function pathTo(tree: Category[], slug?: string): Category[] {
  for (const category of tree) {
    if (category.slug === slug) return [category];
    const below = pathTo(category.children, slug);
    if (below.length) return [category, ...below];
  }
  return [];
}

/** The open category among its neighbours, with those inside it and a way up. */
export function CategoryLinks({
  list,
  counts,
}: {
  list: ListFilters;
  counts: { value: string; count: number }[];
}) {
  const t = useTranslations("ProductList");
  const tc = useTranslations("Categories");
  const { data: tree } = useCategories();
  if (!tree) return null;

  const path = pathTo(tree, list.query.category);
  const open = path.at(-1);
  const parent = path.at(-2);
  const countOf = (slug: string) => counts.find(({ value }) => value === slug)?.count ?? 0;
  const link = (category: Category, className?: string) =>
    (countOf(category.slug) > 0 || category === open) && (
      <CategoryLink
        key={category.slug}
        name={category.name}
        count={countOf(category.slug)}
        href={list.categoryHref(category.slug)}
        current={category === open}
        className={className}
      />
    );

  if (!open && !tree.some(({ slug }) => countOf(slug) > 0)) return null;

  return (
    <nav aria-label={t("category")} className={cn(filterBox, "gap-0.5 lg:p-3")}>
      <h3 className="px-1 pt-1 pb-2 text-sm font-bold max-lg:px-0 max-lg:text-[15px] max-lg:font-extrabold">
        {t("category")}
      </h3>
      {open && (
        <Link
          href={list.categoryHref(parent?.slug)}
          scroll={false}
          className="flex min-h-8 items-center gap-1 rounded-[8px] px-3 text-[12.5px] text-text-label hover:text-brand max-lg:min-h-11"
        >
          <ChevronLeft
            className="size-3.5 flex-none rtl:-scale-x-100"
            strokeWidth={2}
            aria-hidden
          />
          {parent?.name ?? tc("all")}
        </Link>
      )}
      {(parent?.children ?? tree).flatMap((category) => [
        link(category),
        ...(category === open ? category.children.map((child) => link(child, "ps-7")) : []),
      ])}
    </nav>
  );
}

export function CategoryLink({
  name,
  count,
  href,
  current,
  className,
}: {
  name: string;
  count: number;
  href: string;
  current: boolean;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-9 items-center justify-between gap-2 rounded-[8px] ps-3 pe-2.5 text-[13.5px] text-text-body hover:text-brand max-lg:min-h-11 max-lg:text-[15px]",
        current &&
          "bg-soft font-bold text-ink shadow-[inset_3px_0_0_var(--color-ink)] rtl:shadow-[inset_-3px_0_0_var(--color-ink)]",
        className,
      )}
    >
      {name}
      <span className="text-xs font-medium text-text-label tabular-nums">
        {formatNumber(count, locale)}
      </span>
    </Link>
  );
}
