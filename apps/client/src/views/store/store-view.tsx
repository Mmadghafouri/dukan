"use client";

import { WifiOff } from "lucide-react";
import { motion } from "motion/react";
import { notFound } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import { Crumbs } from "@/components/crumbs";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useStore } from "@/modules/catalog/use-catalog";
import { useListFilters, type ListFilters } from "@/modules/catalog/use-list-filters";
import { Button } from "@/ui/button";
import { chipClass } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { listPage, ProductResults } from "@/views/product-list/product-list-view";
import { CategoryLink } from "@/widgets/filters/category-links";
import { filterBox } from "@/widgets/filters/filter-box";
import { StoreAbout } from "./store-about";
import { StoreReviews } from "./store-reviews";
import { StoreCard, type Store } from "./store-card";

const TABS = ["products", "reviews", "about"] as const;

/**
 * A seller's storefront (A v2 · Seller storefront, M-Store): the store card, its products, its
 * reviews and its About. Mobile shows one of the three at a time.
 */
export function StoreView({ slug }: { slug: string }) {
  const t = useTranslations("Store");
  const tc = useTranslations("Categories");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const { data: store, isError, refetch } = useStore(slug);
  const list = useListFilters({ store: slug });
  const [tab, setTab] = useState<(typeof TABS)[number]>("products");

  if (store === null) notFound();
  if (isError && !store) {
    return (
      <main className={listPage}>
        <EmptyState
          icon={<WifiOff aria-hidden />}
          title={t("failed")}
          text={tc("failedText")}
          action={
            <Button variant="white" onClick={() => refetch()}>
              {tc("retry")}
            </Button>
          }
        />
      </main>
    );
  }
  if (!store) return <StoreSkeleton />;

  const { name, city, productCount } = store;
  const items = ts("items", { count: productCount, n: formatNumber(productCount, locale) });

  return (
    <main className={listPage}>
      <Crumbs page={name} />
      <StoreCard store={store} />

      <div
        role="group"
        aria-label={t("sections")}
        className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1 md:hidden"
      >
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "relative h-10 cursor-pointer rounded-lg text-sm font-semibold text-text-support transition-colors duration-(--duration-fast)",
              tab === key && "font-extrabold text-surface",
            )}
          >
            {tab === key && (
              <motion.span
                layoutId="store-tab"
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="absolute inset-0 rounded-lg bg-ink"
              />
            )}
            <span className="relative">{t(key)}</span>
          </button>
        ))}
      </div>

      <section
        id="store-products"
        aria-label={t("products")}
        className={cn("flex flex-col gap-3 lg:gap-5", tab !== "products" && "max-md:hidden")}
      >
        <StoreCategoryChips store={store} list={list} />
        <ProductResults
          list={list}
          note={city ? t("pricesFrom", { name, city }) : t("prices", { name })}
          categories={<StoreCategories store={store} list={list} />}
          heading={({ status, sorts }) => (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex min-w-0 items-baseline justify-between gap-3 max-lg:w-full">
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold lg:text-xl">
                    {store.categories.find(({ value }) => value === list.query.category)?.label ??
                      t("allProducts")}
                  </h2>
                  <p className="mt-1 text-sm text-text-label max-lg:hidden">
                    {t("soldBy", { items, name })}
                  </p>
                </div>
                <div className="lg:hidden">{status}</div>
              </div>
              {sorts}
            </div>
          )}
        />
      </section>

      <StoreReviews
        slug={slug}
        name={name}
        className={cn("md:mt-3", tab !== "reviews" && "max-md:hidden")}
      />
      <StoreAbout store={store} className={cn(tab !== "about" && "max-md:hidden")} />
    </main>
  );
}

/** The store's categories among the filters. */
function StoreCategories({ store, list }: { store: Store; list: ListFilters }) {
  const t = useTranslations("Store");
  const link = (name: string, count: number, slug?: string) => (
    <CategoryLink
      key={slug ?? ""}
      name={name}
      count={count}
      href={list.categoryHref(slug)}
      current={slug === list.query.category}
    />
  );
  return (
    <nav aria-label={t("categories")} className={cn(filterBox, "gap-0.5 lg:p-3")}>
      <h3 className="px-1 pt-1 pb-2 text-sm font-bold max-lg:px-0 max-lg:text-[15px] max-lg:font-extrabold">
        {t("categories")}
      </h3>
      {link(t("allProducts"), store.productCount)}
      {store.categories.map(({ value, label, count }) => link(label, count, value))}
    </nav>
  );
}

/** The same on small screens: a row that swipes to the screen's edges. */
function StoreCategoryChips({ store, list }: { store: Store; list: ListFilters }) {
  const t = useTranslations("Store");
  const all = { value: undefined, label: t("all"), count: store.productCount };
  return (
    <nav
      aria-label={t("categories")}
      className="-mx-5 flex snap-x scroll-ps-5 [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-1 md:-mx-8 md:scroll-ps-8 md:px-8 lg:hidden"
    >
      {[all, ...store.categories].map(({ value, label, count }) => {
        const on = list.query.category === value;
        return (
          <Link
            key={value ?? ""}
            href={list.categoryHref(value)}
            scroll={false}
            data-keep-scroll
            aria-current={on ? "page" : undefined}
            className={cn(
              chipClass,
              "h-10 snap-start font-semibold max-md:h-10",
              on && "border-ink bg-ink text-surface hover:border-ink",
            )}
          >
            {label}
            <span
              className={cn(
                "flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-soft px-1.25 text-[11.5px] font-extrabold tabular-nums",
                on && "bg-surface/20",
              )}
            >
              <Count value={count} />
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** While the store is on its way, and in the prerendered page. */
export function StoreSkeleton() {
  return (
    <main className={listPage}>
      <Skeleton className="h-36 rounded-3xl md:h-60 md:rounded-[20px]" />
      <Skeleton className="h-12 rounded-xl" />
      <Skeleton className="h-100 rounded-[20px]" />
    </main>
  );
}
