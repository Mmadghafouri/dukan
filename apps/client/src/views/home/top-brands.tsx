"use client";

import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useBrands, useProducts } from "@/modules/catalog/use-catalog";
import { Chip } from "@/ui/chip";
import { useNear } from "./product-rows";
import { useRotation } from "./use-rotation";

const COUNT = 6;
const MS = 3500;
const tints = ["bg-navy text-surface", "bg-peach", "bg-navy-tint", "bg-brand-tint", "bg-soft"];

// The six best-selling brands, one at a time with its products (A v2 · Home)
export function TopBrands() {
  const t = useTranslations("Home");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const { ref, near } = useNear();
  const { data: allBrands, isError } = useBrands();
  const brands = allBrands?.slice(0, COUNT) ?? [];
  const { index, running, pick, stop } = useRotation(near ? brands.length : 0, MS);
  const brand = brands[index];
  // The next brand is ready before its turn
  const next = brands[(index + 1) % brands.length];
  const ofBrand = (slug = "") => ({ brand: [slug], sort: "best_selling" as const });
  const { data } = useProducts(ofBrand(brand?.slug), { enabled: near && !!brand });
  useProducts(ofBrand(next?.slug), { enabled: near && running && !!next });

  if (isError) return null;
  return (
    <section
      ref={ref}
      onFocus={stop}
      className="flex flex-col gap-4.5 rounded-[20px] border border-line-card bg-surface p-5.5 max-md:gap-3.5 max-md:rounded-3xl max-md:border-0 max-md:p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[22px] font-extrabold tracking-[-0.02em] max-md:text-lg rtl:tracking-normal">
          {t("brands")}
        </h2>
        <span className="text-[12.5px] text-text-label">
          {t(running ? "brandsHint" : "brandsPaused")}
        </span>
      </div>
      <div
        role="group"
        aria-label={t("brands")}
        className="flex flex-wrap gap-2 max-md:-mx-4 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4"
      >
        {brands.map(({ slug, name }, i) => (
          <Chip
            key={slug}
            pressed={i === index}
            onClick={() => pick(i)}
            className="relative h-10 overflow-hidden px-4.5 text-sm font-bold max-md:flex-none"
          >
            {name}
            {i === index && running && (
              <motion.span
                aria-hidden
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: MS / 1000, ease: "linear" }}
                className="absolute start-0 bottom-0 h-0.75 bg-brand"
              />
            )}
          </Chip>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
        <Link
          href={`/b/${brand?.slug ?? ""}`}
          className={cn(
            "flex min-w-0 flex-col gap-2.5 rounded-xl p-5.5 text-ink transition-colors duration-400 max-md:rounded-lg max-md:p-4",
            tints[index % tints.length],
          )}
        >
          <span className="text-xs font-bold tracking-[.08em] uppercase opacity-80 rtl:tracking-normal">
            {t("brandOfMoment")}
          </span>
          <bdi className="truncate text-[40px] leading-tight font-extrabold tracking-[-0.04em] max-md:text-[30px]">
            {brand?.name}
          </bdi>
          <span className="mt-auto flex flex-wrap items-center justify-between gap-2 text-[13.5px] font-bold">
            <span>
              {data && ts("items", { count: data.total, n: formatNumber(data.total, locale) })}
            </span>
            <span className="flex items-center gap-1">
              {t("shopAll")}
              <ChevronRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
            </span>
          </span>
        </Link>
        <div className="grid grid-cols-2 gap-3 md:col-span-2 md:gap-3.5 md:max-lg:*:nth-[n+3]:hidden lg:col-span-3 lg:grid-cols-4">
          {data
            ? data.products.slice(0, 4).map((p) => <ProductCard key={p.slug} product={p} />)
            : Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}
        </div>
      </div>
    </section>
  );
}
