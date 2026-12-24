"use client";

import { Tabs } from "@base-ui/react/tabs";
import {
  Blocks,
  BookOpen,
  ChevronRight,
  Dumbbell,
  House,
  LayoutGrid,
  Plug,
  RefreshCw,
  Search,
  Shirt,
  Sparkles,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useCategories } from "@/modules/catalog/use-catalog";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { Department } from "./department";

const USED = "used";
// By the icon name a department has in the catalog
const icons: Record<string, LucideIcon> = {
  plug: Plug,
  shirt: Shirt,
  house: House,
  sparkles: Sparkles,
  dumbbell: Dumbbell,
  "book-open": BookOpen,
  blocks: Blocks,
};

// No frame exists for large screens: from 1024 px the page takes the content width (B4)
const page =
  "mx-auto flex w-full max-w-160 flex-1 flex-col pt-1 md:pt-5 md:pb-10 lg:max-w-320 lg:px-3";

/** The Categories tab (M-Categories): pick a department, then a type, a brand or a product in it. */
export function CategoriesView() {
  const t = useTranslations("CategoriesTab");
  const tc = useTranslations("Categories");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const { data: departments, isError, refetch } = useCategories();
  // In the URL, so Back from a product returns to the same department
  const [picked, setPicked] = useQueryState("department", parseAsString);

  if (isError && !departments) {
    return (
      <main className={cn(page, "px-5")}>
        <EmptyState
          icon={<WifiOff aria-hidden />}
          title={tc("failed")}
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
  if (!departments) return <CategoriesSkeleton />;

  const total = departments.reduce((sum, { count }) => sum + count, 0);
  const items = ts("items", { count: total, n: formatNumber(total, locale) });
  const tabs = [
    ...departments.map(({ slug, name, icon }) => ({
      slug,
      name,
      Icon: icons[icon ?? ""] ?? LayoutGrid,
    })),
    { slug: USED, name: tc("used"), Icon: RefreshCw },
  ];
  const open = tabs.find(({ slug }) => slug === picked) ?? tabs[0]!;

  return (
    <main className={page}>
      <div className="px-5">
        <p className="text-[12.5px] leading-4 font-semibold text-text-label">
          {t("departments", {
            count: departments.length,
            n: formatNumber(departments.length, locale),
          })}
          {" · "}
          {items}
        </p>
        <h1 className="text-[30px] leading-9 font-extrabold tracking-[-0.03em] rtl:leading-normal rtl:tracking-normal">
          {t("title")}
        </h1>
      </div>
      <Tabs.Root value={open.slug} onValueChange={(slug: string) => void setPicked(slug)}>
        {/* 68 px: under the sticky mobile header */}
        <div className="sticky top-17 z-20 bg-page pt-3 pb-2 md:top-(--header-row)">
          <Tabs.List
            activateOnFocus
            aria-label={tc("departments")}
            className="flex [scrollbar-width:none] gap-1 overflow-x-auto px-3 py-1 lg:gap-3"
          >
            {tabs.map(({ slug, name, Icon }) => (
              <Tabs.Tab
                key={slug}
                value={slug}
                className="group flex w-19 flex-none cursor-pointer flex-col items-center gap-2 rounded-[20px] text-center text-xs leading-[1.25] font-semibold text-text-support data-active:font-extrabold data-active:text-ink lg:w-24"
              >
                <span className="flex size-15 items-center justify-center rounded-[20px] bg-surface text-ink transition-colors duration-200 group-hover:bg-soft group-data-active:bg-ink group-data-active:text-surface">
                  <Icon className="size-6" strokeWidth={1.7} aria-hidden />
                </span>
                {name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </div>
        {tabs.map(({ slug, name }) => (
          <Tabs.Panel
            key={slug}
            value={slug}
            tabIndex={-1}
            className="transition-[opacity,translate] duration-250 ease-out outline-none data-starting-style:translate-y-1.5 data-starting-style:opacity-0"
          >
            <Department
              name={name}
              department={departments.find((d) => d.slug === slug)}
              all={departments}
            />
          </Tabs.Panel>
        ))}
      </Tabs.Root>
      <Link
        href="/search"
        className="mx-5 mt-7 flex items-center gap-3 rounded-3xl bg-surface p-4 text-ink"
      >
        <span className="flex size-11 flex-none items-center justify-center rounded-lg bg-page">
          <Search className="size-5" strokeWidth={1.8} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-[13.5px] leading-[1.35]">
          <b className="block text-[14.5px]">{t("notSure")}</b>
          <span className="text-text-label">{t("seeAllItems", { items })}</span>
        </span>
        <ChevronRight
          className="size-4 flex-none text-text-label rtl:-scale-x-100"
          strokeWidth={2}
          aria-hidden
        />
      </Link>
    </main>
  );
}

/** While the categories load, and in the prerendered page. */
export function CategoriesSkeleton() {
  return (
    <main className={cn(page, "gap-4 px-5")}>
      <Skeleton className="h-13 w-48" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="size-15 flex-none rounded-[20px]" />
        ))}
      </div>
      <Skeleton className="h-53 rounded-sheet" />
      <Skeleton className="h-82 rounded-3xl" />
    </main>
  );
}
