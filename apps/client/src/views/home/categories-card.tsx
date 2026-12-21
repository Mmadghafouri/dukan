"use client";

import {
  BookOpen,
  Dumbbell,
  Headphones,
  House,
  Laptop,
  RefreshCw,
  Shirt,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { SectionHead } from "@/components/section-head";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { useCategories, useProducts } from "@/modules/catalog/use-catalog";

type Category = components["schemas"]["Category"];

// Two-tone icons on tinted tiles. `mobile` marks the five of M-Home, with that frame's tints.
export const tiles = [
  {
    key: "phones",
    slug: "phones",
    Icon: Smartphone,
    tint: "bg-tile-red text-brand",
    mobile: "max-md:bg-navy-tint max-md:text-navy-text",
  },
  {
    key: "laptops",
    slug: "laptops",
    Icon: Laptop,
    tint: "bg-tile-blue text-tile-blue-ink",
    mobile: "max-md:bg-success-tint max-md:text-success-text",
  },
  {
    key: "audio",
    slug: "audio",
    Icon: Headphones,
    tint: "bg-tile-violet text-tile-violet-ink",
    mobile: "max-md:bg-amber-tint max-md:text-amber-text",
  },
  {
    key: "home",
    slug: "home-and-kitchen",
    Icon: House,
    tint: "bg-tile-green text-tile-green-ink",
    mobile: undefined,
  },
  {
    key: "fashion",
    slug: "fashion",
    Icon: Shirt,
    tint: "bg-tile-orange text-tile-orange-ink",
    mobile: "max-md:bg-peach max-md:text-peach-text",
  },
  {
    key: "beauty",
    slug: "beauty",
    Icon: Sparkles,
    tint: "bg-tile-pink text-tile-pink-ink",
    mobile: undefined,
  },
  {
    key: "sports",
    slug: "sports",
    Icon: Dumbbell,
    tint: "bg-tile-teal text-tile-teal-ink",
    mobile: undefined,
  },
  {
    key: "books",
    slug: "books",
    Icon: BookOpen,
    tint: "bg-amber-tint text-amber-text",
    mobile: undefined,
  },
  {
    key: "used",
    slug: undefined,
    Icon: RefreshCw,
    tint: "bg-ink text-amber",
    mobile: "max-md:bg-brand-tint max-md:text-brand",
  },
] as const;

export const flat = (categories: Category[]): Category[] =>
  categories.flatMap((c) => [c, ...flat(c.children)]);

export function CategoriesCard() {
  const t = useTranslations("Home");
  const tc = useTranslations("Categories");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const categories = flat(useCategories().data ?? []);
  const used = useProducts({ condition: ["used"], sort: "best_selling" }).data?.total;

  return (
    <section className="flex flex-col gap-4 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:p-5">
      <div className="max-md:hidden">
        <SectionHead
          small
          title={t("byCategory")}
          href="/search"
          link={
            categories.length
              ? t("allCategories", { n: formatNumber(categories.length, locale) })
              : tc("all")
          }
        />
      </div>
      <ul className="grid grid-cols-5 gap-2 md:gap-2.5 lg:grid-cols-9">
        {tiles.map(({ key, slug, Icon, tint, mobile }) => {
          const count = slug ? categories.find((c) => c.slug === slug)?.count : used;
          return (
            <li key={key} className={cn("min-w-0", !mobile && "max-md:hidden")}>
              <Link
                href={slug ? `/c/${slug}` : "/search?condition=used"}
                className="flex h-full flex-col items-center gap-2 rounded-[16px] text-center text-ink transition-colors duration-(--duration-fast) hover:border-line-strong md:gap-2.5 md:border md:border-line-divider md:bg-page/60 md:px-1.5 md:pt-4 md:pb-3.5"
              >
                <span
                  className={cn(
                    "flex size-14.5 items-center justify-center rounded-xl max-[359px]:size-12 md:size-15",
                    tint,
                    mobile,
                  )}
                >
                  <Icon
                    className={cn("size-6 md:size-7.5", slug && "md:fill-surface")}
                    strokeWidth={1.6}
                    aria-hidden
                  />
                </span>
                <span className="line-clamp-2 max-w-full text-xs leading-[1.25] font-semibold wrap-break-word max-[359px]:text-[11px] md:text-[13.5px] md:font-bold">
                  {tc(key)}
                </span>
                {/* Keeps its line while the count loads */}
                <span className="-mt-1.5 min-h-[1lh] text-[11.5px] text-text-label max-md:hidden">
                  {count !== undefined && ts("items", { count, n: formatNumber(count, locale) })}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
