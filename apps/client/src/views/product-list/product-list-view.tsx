"use client";

import { SearchX, WifiOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { notFound } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { useSmallScreen } from "@/lib/use-small-screen";
import { cn } from "@/lib/utils";
import type { Preset } from "@/modules/catalog/presets";
import { useBrands, useCategories, useProductList } from "@/modules/catalog/use-catalog";
import { SORTS, useListFilters, type ListFilters } from "@/modules/catalog/use-list-filters";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { pathTo } from "@/widgets/filters/category-links";
import { FilterPanel } from "@/widgets/filters/filter-panel";
import { PresetChips } from "@/widgets/filters/preset-filter";
import { AppliedChips, useApplied } from "./applied-chips";
import { NoResults } from "./no-results";
import { Pages } from "./pages";
import { PresetBanner } from "./preset-banner";
import { SortFilterSheets } from "./sort-filter-sheets";

// Clipped: cards that fade out while the list changes can reach past the screen
export const listPage =
  "overflow-x-clip mx-auto flex w-full max-w-320 flex-1 flex-col gap-3 px-5 pt-1 md:px-8 md:pt-5 lg:gap-5 lg:pb-10";
const columns = "grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]";
const cards = "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-3.5 xl:grid-cols-4";
const cardKind = { deals: "deal", best: "best", used: "used", new: "arrival" } as const;

/**
 * The products of a search, a category, a brand (A v2 · Product list, M-Products) or one of the
 * header's four lists (A v3 · Deals, Best sellers, Used and refurbished, New arrivals).
 */
export function ProductListView({
  category,
  brand,
  preset,
}: {
  category?: string;
  brand?: string;
  preset?: Preset;
}) {
  const list = useListFilters({ category, brand, preset });
  return (
    <main className={listPage}>
      <ProductResults
        list={list}
        heading={({ status, sorts }) => (
          <Heading
            category={list.query.category}
            brand={brand}
            preset={preset}
            q={list.query.q}
            sorts={sorts}
          >
            {status}
          </Heading>
        )}
      />
    </main>
  );
}

/**
 * A product list with its sorting, filters and pages. Large screens turn pages; small ones add the
 * next page below. A search that finds nothing becomes the No results page.
 */
export function ProductResults({
  list,
  heading,
  categories,
  note,
}: {
  list: ListFilters;
  heading: (parts: { status: React.ReactNode; sorts: React.ReactNode }) => React.ReactNode;
  /** In place of the category tree among the filters. */
  categories?: React.ReactNode;
  /** The green label above the cards. */
  note?: string;
}) {
  const t = useTranslations("ProductList");
  const tc = useTranslations("Categories");
  const tp = useTranslations("Product");
  const ts = useTranslations("Search");
  const tl = useTranslations("Preset");
  const locale = useLocale() as Locale;
  const small = useSmallScreen();

  const { query, state, fixed, set, clear, setPage } = list;
  const { data, products, lastPage, isError, isPlaceholderData, refetch } = useProductList(
    query,
    small,
  );
  const applied = useApplied(list, data?.filters);
  // The page's own filter comes first; taking it off opens all products
  const presetLabel = {
    deals: t("discount"),
    best: t("sorts.best_selling"),
    used: t("used"),
    new: tl("newest"),
  };
  const chips =
    fixed.preset && data
      ? [{ key: "preset", label: presetLabel[fixed.preset], href: list.exitHref() }, ...applied]
      : applied;

  // A page past the end, from an old link, becomes the last one
  const tooFar = data !== undefined && !isPlaceholderData && query.page > lastPage;
  const toLastPage = useEffectEvent(() => setPage(lastPage, { history: "replace" }));
  useEffect(() => {
    if (tooFar) toLastPage();
  }, [tooFar]);

  const n = (value: number) => formatNumber(value, locale);
  const items = data && ts("items", { count: data.total, n: n(data.total) });
  // Those cards show the grade and what it saves, as on Home
  const onlyUsed = query.condition.length > 0 && !query.condition.includes("new");
  const sellers = state.store.length || (data?.filters.store.length ?? 0);
  const shown = data ? Math.min(query.page * data.pageSize, data.total) : 0;

  if (query.q && data?.total === 0)
    return <NoResults q={query.q} applied={applied} clear={clear} />;

  return (
    <>
      {heading({
        sorts: (
          <div role="group" aria-label={t("sortBy")} className="flex flex-wrap gap-2 max-lg:hidden">
            {SORTS.map((sort) => (
              <Chip key={sort} pressed={state.sort === sort} onClick={() => set({ sort })}>
                {t(`sorts.${sort}`)}
              </Chip>
            ))}
          </div>
        ),
        status: (
          <p role="status" className="flex-none text-[12.5px] text-text-label lg:text-sm">
            {data && (
              <>
                <span className="lg:hidden">{items}</span>
                <span className="max-lg:hidden">
                  {sellers > 0
                    ? t("summary", {
                        items: items!,
                        sellers: tp("sellers", { count: sellers, n: n(sellers) }),
                      })
                    : items}
                </span>
              </>
            )}
          </p>
        ),
      })}
      <SortFilterSheets list={list} data={data} applied={chips.length} categories={categories} />
      <AppliedChips applied={chips} onClear={clear} />
      <PresetBanner list={list} data={data} />
      <PresetChips list={list} data={data} />

      {isError && !data ? (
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
      ) : (
        <div className={columns}>
          <aside aria-label={t("filters")} className="max-lg:hidden">
            {data ? (
              <FilterPanel list={list} data={data} categories={categories} />
            ) : (
              <FiltersSkeleton />
            )}
          </aside>
          <section aria-label={ts("products")} className="flex min-w-0 flex-col gap-4 max-lg:mt-1">
            {data?.total === 0 ? (
              <EmptyState
                icon={<SearchX aria-hidden />}
                title={t("noMatch")}
                text={applied.length ? t("fewerFilters") : ts("noneText")}
                action={
                  applied.length ? (
                    <Button variant="white" onClick={clear}>
                      {t("clearFilters")}
                    </Button>
                  ) : (
                    <Link href="/search" className={buttonVariants({ variant: "white" })}>
                      {t("allProducts")}
                    </Link>
                  )
                }
              />
            ) : (
              <>
                <div className="flex min-h-12.5 flex-wrap items-center gap-3 rounded-lg border border-line-card bg-surface py-2.5 ps-4 pe-3 text-[13.5px] text-text-body max-lg:hidden">
                  {data ? (
                    <>
                      <span>
                        {t.rich("showing", {
                          from: n((query.page - 1) * data.pageSize + 1),
                          to: n(shown),
                          total: n(data.total),
                          b: (text) => <b className="text-ink tabular-nums">{text}</b>,
                        })}
                      </span>
                      <span className="rounded-full bg-success-tint px-2.5 py-1 text-[12.5px] font-semibold text-success-text">
                        {note ?? t("bestOffer")}
                      </span>
                    </>
                  ) : (
                    <Skeleton className="h-5 w-52" />
                  )}
                </div>
                <ul
                  aria-busy={isPlaceholderData || !data}
                  className={cn(
                    cards,
                    "relative transition-opacity duration-(--duration-fast)",
                    isPlaceholderData && !(small && query.page > 1) && "opacity-60",
                  )}
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    {(data ? products : Array<undefined>(12).fill(undefined)).map((product, i) => (
                      <motion.li
                        key={product?.slug ?? `loading${i}`}
                        layout="position"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className="grid min-w-0"
                      >
                        {product ? (
                          <ProductCard
                            product={product}
                            kind={
                              fixed.preset
                                ? cardKind[fixed.preset]
                                : onlyUsed
                                  ? "used"
                                  : fixed.store
                                    ? "store"
                                    : undefined
                            }
                            detailed={!!fixed.preset}
                            comparable
                            className="md:border"
                          />
                        ) : (
                          <ProductCardSkeleton />
                        )}
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                {data && small && (
                  <div className="mt-1 flex flex-col items-center gap-2.5">
                    <span className="text-[12.5px] text-text-label tabular-nums">
                      {t("shownOf", { shown: n(shown), total: n(data.total) })}
                    </span>
                    {query.page < lastPage && (
                      <Button
                        variant="white"
                        size="44"
                        // Replaces the step, so Back leaves the list instead of shortening it
                        onClick={() => setPage(query.page + 1, { history: "replace" })}
                      >
                        {t("loadMore")}
                      </Button>
                    )}
                  </div>
                )}
                {data && !small && (
                  <Pages
                    page={query.page}
                    last={lastPage}
                    onPage={(to) => setPage(to, { scroll: true })}
                  />
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/** The way here from Home (large screens), then what is listed. */
function Heading({
  category,
  brand,
  preset,
  q,
  sorts,
  children,
}: {
  category?: string;
  brand?: string;
  preset?: Preset;
  q?: string;
  sorts: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations("ProductList");
  const tm = useTranslations("Mobile");
  const ts = useTranslations("Search");
  const tp = useTranslations("Presets");
  const { data: tree } = useCategories();
  const { data: brands } = useBrands();
  const path = q || brand ? [] : pathTo(tree ?? [], category);
  const brandName = brands?.find(({ slug }) => slug === brand)?.name;
  if (brand && brands && !brandName) notFound();
  if (category && !q && !brand && tree && !path.length) notFound();

  const title = preset
    ? tp(preset)
    : brand
      ? brandName
      : q
        ? t("results", { q })
        : category
          ? path.at(-1)?.name
          : t("allProducts");
  return (
    <>
      <p className="text-[13px] text-text-label max-lg:hidden">
        <Link href="/" className="hover:text-brand">
          {tm("home")}
        </Link>
        {path.slice(0, -1).map(({ slug, name }) => (
          <span key={slug}>
            {" / "}
            <Link href={`/c/${slug}`} className="hover:text-brand">
              {name}
            </Link>
          </span>
        ))}
        {" / "}
        <b className="text-ink">{preset || brand || path.length ? title : ts("label")}</b>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-baseline justify-between gap-3 max-lg:w-full lg:flex-col lg:items-start lg:gap-1.5">
          <h1 className="min-w-0 text-[22px] leading-7 font-extrabold tracking-[-0.02em] wrap-anywhere lg:text-[30px] lg:leading-9 rtl:tracking-normal">
            {title ?? <Skeleton className="h-7 w-36 lg:h-9" />}
          </h1>
          {children}
        </div>
        {sorts}
      </div>
    </>
  );
}

function FiltersSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {["h-44", "h-48", "h-64", "h-32"].map((height) => (
        <Skeleton key={height} className={cn("rounded-lg", height)} />
      ))}
    </div>
  );
}

/** While the URL is not known yet, in the prerendered page. */
export function ProductListSkeleton() {
  return (
    <main className={listPage}>
      <Skeleton className="h-7 w-36 lg:h-9 lg:w-52" />
      <Skeleton className="h-11 rounded-lg lg:hidden" />
      <div className={columns}>
        <div className="max-lg:hidden">
          <FiltersSkeleton />
        </div>
        <div className={cards}>
          {Array.from({ length: 12 }, (_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </main>
  );
}
