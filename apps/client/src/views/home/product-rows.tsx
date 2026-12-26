"use client";

import { RefreshCw } from "lucide-react";
import { useInView } from "motion/react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { SectionHead } from "@/components/section-head";
import { Link } from "@/i18n/navigation";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { useCategories, useProducts } from "@/modules/catalog/use-catalog";
import { Chip } from "@/ui/chip";

type Category = components["schemas"]["Category"];

/** True from the moment a section is about to scroll in; never for one hidden on this screen. */
export function useNear() {
  const ref = useRef<HTMLElement>(null);
  return { ref, near: useInView(ref, { once: true, margin: "400px 0px" }) };
}

/**
 * One or two rows of cards, skeletons until they arrive. Tablets show three in a row and drop the
 * cards that would start a row of their own.
 */
function Cards({
  products,
  count,
  kind,
}: {
  products?: components["schemas"]["ProductCard"][];
  count: 5 | 6 | 10;
  kind?: "used" | "arrival";
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-3.5",
        count === 6 ? "md:gap-3 xl:grid-cols-6" : "lg:grid-cols-5",
        count === 5 && "max-md:*:nth-[n+5]:hidden md:max-lg:*:nth-[n+4]:hidden",
        count === 6 && "max-md:*:nth-[n+5]:hidden",
        count === 10 && "max-md:*:nth-[n+5]:hidden md:max-lg:*:nth-[n+10]:hidden",
      )}
    >
      {products
        ? products.slice(0, count).map((p) => <ProductCard key={p.slug} product={p} kind={kind} />)
        : Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} />)}
    </div>
  );
}

// Phones show Best sellers, Fashion, Used deals, New arrivals and Top brands; category rails are
// desktop only
export function BestSellers() {
  const t = useTranslations("Home");
  const { ref, near } = useNear();
  const { data, isError } = useProducts({ sort: "best_selling" }, { enabled: near });
  if (isError) return null;
  return (
    <section ref={ref} className="flex flex-col gap-4">
      <SectionHead title={t("best")} href="/best-sellers" link={t("viewAll")} />
      <Cards products={data?.products} count={10} />
    </section>
  );
}

export function NewArrivals() {
  const t = useTranslations("Home");
  const { ref, near } = useNear();
  const { data, isError } = useProducts({ sort: "newest" }, { enabled: near });
  if (isError) return null;
  return (
    <section ref={ref} className="flex flex-col gap-4">
      <SectionHead title={t("arrivals")} note={t("arrivalsText")} href="/new" link={t("viewAll")} />
      <Cards products={data?.products} count={5} kind="arrival" />
    </section>
  );
}

function find(categories: Category[], slug: string): Category | undefined {
  for (const category of categories) {
    const found = category.slug === slug ? category : find(category.children, slug);
    if (found) return found;
  }
}

export function CategoryRail({ slug }: { slug: string }) {
  const t = useTranslations("Home");
  const { ref, near } = useNear();
  const category = find(useCategories().data ?? [], slug);
  const { data, isError } = useProducts(
    { category: slug, sort: "best_selling" },
    { enabled: near },
  );
  if (isError || data?.total === 0) return null;
  return (
    <section ref={ref} className="flex flex-col gap-4 max-md:hidden">
      <SectionHead title={category?.name ?? "\u00a0"} href={`/c/${slug}`} link={t("viewAll")} />
      <Cards products={data?.products} count={5} />
    </section>
  );
}

// The tabs are the categories below Fashion
export function Fashion() {
  const t = useTranslations("Home");
  const { ref, near } = useNear();
  const tabs = find(useCategories().data ?? [], "fashion")?.children ?? [];
  const [picked, setPicked] = useState<string>();
  const category = picked ?? tabs[0]?.slug;
  const { data, isError } = useProducts(
    { category, sort: "best_selling" },
    { enabled: near && category !== undefined },
  );
  if (isError) return null;
  return (
    <section ref={ref} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-2xl font-extrabold tracking-[-0.02em] max-md:text-lg rtl:tracking-normal">
          {t("fashion")}
        </h2>
        {/* On phones the tabs are a swipe row of their own under the title */}
        <div
          role="group"
          aria-label={t("fashion")}
          className="flex flex-wrap gap-1.5 max-md:order-last max-md:-mx-5 max-md:w-[calc(100%+2.5rem)] max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
        >
          {tabs.map(({ slug, name }) => (
            <Chip
              key={slug}
              pressed={slug === category}
              onClick={() => setPicked(slug)}
              className="px-3.5 font-semibold max-md:flex-none"
            >
              {name}
            </Chip>
          ))}
        </div>
        <Link
          href="/c/fashion"
          className="ms-auto rounded-sm text-sm font-semibold text-brand-text hover:text-brand-deep max-md:text-[13.5px] max-md:font-bold"
        >
          {t("viewAllFashion")}
        </Link>
      </div>
      <Cards products={data?.products} count={5} />
    </section>
  );
}

export function UsedDeals() {
  const t = useTranslations("Home");
  const { ref, near } = useNear();
  const { data, isError } = useProducts(
    { condition: ["used"], sort: "best_selling" },
    { enabled: near },
  );
  if (isError || data?.total === 0) return null;
  return (
    <section
      ref={ref}
      className="flex flex-col gap-4 rounded-[20px] bg-amber-tint p-6 max-md:rounded-3xl max-md:p-4"
    >
      {/* Phones: icon, title and link on one row, the line under them full width */}
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1">
        <span className="flex size-10 flex-none items-center justify-center rounded-md bg-amber text-ink max-md:size-9 md:row-span-2">
          <RefreshCw className="size-5.5 max-md:size-5" strokeWidth={1.8} aria-hidden />
        </span>
        <h2 className="min-w-0 text-[22px] font-extrabold tracking-[-0.02em] max-md:text-lg max-md:leading-tight md:self-end rtl:tracking-normal">
          {t("usedDeals")}
        </h2>
        <Link
          href="/used"
          className="flex-none rounded-sm text-sm font-semibold text-amber-text hover:text-ink max-md:text-[13.5px] max-md:font-bold md:row-span-2"
        >
          {t("viewAllUsed")}
        </Link>
        <p className="text-[13px] text-amber-text max-md:col-span-3 max-md:text-[12.5px] md:col-start-2 md:self-start">
          {t("usedDealsText")}
        </p>
      </div>
      <Cards products={data?.products} count={6} kind="used" />
    </section>
  );
}
