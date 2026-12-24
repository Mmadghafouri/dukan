"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { BrandTile } from "@/components/brand-tile";
import { Price } from "@/components/price";
import { Rating } from "@/components/rating";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { cn, keepLatinEnd } from "@/lib/utils";
import { useProducts } from "@/modules/catalog/use-catalog";
import { Skeleton } from "@/ui/skeleton";

type Category = components["schemas"]["Category"];

// Swipe rails on phones; from 1024 px everything fits, so they wrap instead of being cut off
const rail =
  "flex [scrollbar-width:none] snap-x overflow-x-auto py-1 lg:flex-wrap lg:overflow-visible";
const chevron = "size-4 flex-none rtl:-scale-x-100";

/** Only the categories that hold something, counted by `countOf`. */
const withProducts = (
  categories: Category[],
  countOf: (category: Category) => number,
): Category[] =>
  categories
    .map((c) => ({ ...c, count: countOf(c), children: withProducts(c.children, countOf) }))
    .filter(({ count }) => count > 0);

/** One department of the Categories tab; without one, the used products of all of them. */
export function Department({
  name,
  department,
  all,
}: {
  name: string;
  department?: Category;
  all: Category[];
}) {
  const t = useTranslations("CategoriesTab");
  const tc = useTranslations("Categories");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const { data } = useProducts(
    department
      ? { category: department.slug, sort: "most_viewed" }
      : { condition: ["used"], sort: "most_viewed" },
  );

  const used = new Map(data?.filters.category.map(({ value, count }) => [value, count]));
  const types = department
    ? withProducts(department.children, ({ count }) => count)
    : withProducts(
        all.flatMap(({ children }) => children),
        ({ slug }) => used.get(slug) ?? 0,
      );
  // The level below the types, or the type itself when it has none
  const picks = types.flatMap((type) => (type.children.length ? type.children : [type]));
  const allHref = department ? `/c/${department.slug}` : "/search?condition=used";
  const hrefOf = (slug: string) => (department ? `/c/${slug}` : `${allHref}&category=${slug}`);
  const onSale = data?.filters.discount ?? 0;
  const picture = data?.products[0]?.image;
  const bento = types.slice(0, 4);
  const hasBrands = !!data?.filters.brand.length;
  // The footer's Brands link lands on #brands, which appears only once the products load
  useEffect(() => {
    if (hasBrands && location.hash === "#brands")
      document.getElementById("brands")?.scrollIntoView();
  }, [hasBrands]);

  // Desktop: the banner and the types side by side, then the rows across the full width
  return (
    <div className="flex flex-col lg:grid lg:grid-cols-2">
      <Link
        href={allHref}
        className="relative mx-5 mt-2 block h-53 overflow-hidden rounded-sheet bg-ink text-surface lg:order-1 lg:mt-17 lg:h-auto lg:min-h-53"
      >
        <span
          aria-hidden
          className="absolute -end-8.5 top-5.5 size-49 overflow-hidden rounded-full bg-page lg:end-8 lg:top-1/2 lg:size-80 lg:-translate-y-1/2"
        >
          {picture && <Picture src={picture} className="object-cover" />}
        </span>
        <span className="absolute inset-y-5 start-5 flex w-44 flex-col gap-1.5 lg:inset-y-8 lg:start-8 lg:w-56">
          {onSale > 0 && (
            <span className="flex h-6 items-center self-start rounded-full bg-brand px-2.5 text-[11.5px] font-extrabold">
              {t("onSale", { n: n(onSale) })}
            </span>
          )}
          <b className="mt-1 text-[23px] leading-[1.17] tracking-[-0.02em] rtl:leading-normal rtl:tracking-normal">
            {name}
          </b>
          <span className="line-clamp-2 text-[13px] leading-[1.4] text-surface/75">
            {types.map((type) => type.name).join(" · ")}
          </span>
          <span className="mt-auto flex items-center gap-2 text-[13.5px] font-bold">
            <span className="flex size-9 flex-none items-center justify-center rounded-full bg-surface text-ink">
              <ChevronRight className={chevron} strokeWidth={2} aria-hidden />
            </span>
            {data && t("shopAll", { n: n(data.total) })}
          </span>
        </span>
      </Link>

      {picks.length > 0 && (
        <section className="lg:order-3 lg:col-span-2">
          <Head title={t("quickPicks")} />
          <div className={cn(rail, "scroll-ps-4 gap-1 px-4")}>
            {picks.slice(0, 10).map((pick) => (
              <Link
                key={pick.slug}
                href={hrefOf(pick.slug)}
                className="flex w-21 flex-none snap-start flex-col items-center gap-2 rounded-[16px] text-center text-xs leading-[1.25] font-semibold text-text-body"
              >
                <span className="size-16 overflow-hidden rounded-full bg-surface p-1.5">
                  {pick.image && <Picture src={pick.image} className="rounded-full object-cover" />}
                </span>
                {pick.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {bento.length > 0 && (
        <section className="lg:order-2">
          <Head title={t("byType")} href={allHref} link={t("seeAll")} />
          <div className="grid grid-cols-2 gap-2.5 px-5">
            {bento.map((type, i) => (
              <TypeTile
                key={type.slug}
                type={type}
                href={hrefOf(type.slug)}
                items={ts("items", { count: type.count, n: n(type.count) })}
                shape={shapeOf(i, bento.length)}
              />
            ))}
          </div>
        </section>
      )}

      {!!data?.filters.brand.length && (
        <section id="brands" className="scroll-mt-40 lg:order-4 lg:col-span-2 lg:scroll-mt-4">
          <Head title={tc("topBrands", { name })} />
          <div className={cn(rail, "scroll-ps-5 gap-2.5 px-5")}>
            {data.filters.brand.slice(0, 8).map(({ value, label }) => (
              <span key={value} className="flex-none snap-start">
                <BrandTile brand={{ slug: value, name: label }} />
              </span>
            ))}
          </div>
        </section>
      )}

      {data?.total !== 0 && (
        <section className="lg:order-5 lg:col-span-2">
          <Head title={t("trending", { name })} />
          <div className={cn(rail, "scroll-ps-5 gap-2.5 px-5 lg:grid lg:grid-cols-6")}>
            {data
              ? data.products
                  .slice(0, 6)
                  .map((product, i) => (
                    <TrendingCard key={product.slug} product={product} rank={n(i + 1)} />
                  ))
              : Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-65 w-37.5 flex-none rounded-[20px] lg:w-auto" />
                ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Head({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="mt-5 mb-1 flex min-h-11 items-center justify-between gap-3 px-5">
      <h2 className="text-[19px] leading-6 font-extrabold tracking-[-0.02em] rtl:leading-normal rtl:tracking-normal">
        {title}
      </h2>
      {href && (
        <Link
          href={href}
          className="flex h-11 flex-none items-center gap-1 rounded-sm text-[13.5px] font-bold text-text-support"
        >
          {link}
          <ChevronRight className={chevron} strokeWidth={2} aria-hidden />
        </Link>
      )}
    </div>
  );
}

// The tile, then its picture
const shapes = {
  tall: ["row-span-2 flex-col", "min-h-55 flex-1"],
  small: ["flex-col", "h-21"],
  mid: ["flex-col", "h-33"],
  wide: ["col-span-2 items-center gap-3.5", "h-24 w-37.5 flex-none"],
};

/** Three types and more make a bento: a tall one, two small ones beside it and a wide one. */
function shapeOf(i: number, count: number): keyof typeof shapes {
  if (count < 3) return count === 1 ? "wide" : "mid";
  return i === 0 ? "tall" : i === 3 ? "wide" : "small";
}

function TypeTile({
  type,
  href,
  items,
  shape,
}: {
  type: Category;
  href: string;
  items: string;
  shape: keyof typeof shapes;
}) {
  const [tile, picture] = shapes[shape];
  return (
    <Link
      href={href}
      className={cn("flex min-w-0 gap-2.5 rounded-3xl bg-surface p-2 text-ink", tile)}
    >
      <span className={cn("relative overflow-hidden rounded-[16px] bg-page", picture)}>
        {/* Out of the flow, so a picture never stretches its tile */}
        {type.image && <Picture src={type.image} className="absolute inset-0 object-contain" />}
      </span>
      <span className={cn("flex min-w-0 flex-col gap-0.5", shape !== "wide" && "px-1.5 pb-1")}>
        <b className="text-[15px] leading-5 rtl:leading-normal">{type.name}</b>
        <span className="text-[12.5px] text-text-label">{items}</span>
        {(shape === "tall" || shape === "wide") && type.children.length > 0 && (
          <span className="mt-1 line-clamp-2 text-xs text-text-support">
            {type.children.map(({ name }) => name).join(" · ")}
          </span>
        )}
      </span>
    </Link>
  );
}

function TrendingCard({
  product,
  rank,
}: {
  product: components["schemas"]["ProductCard"];
  rank: string;
}) {
  return (
    <Link
      href={`/p/${product.slug}`}
      // relative: holds the rating's hidden text, which would widen the page from inside the rail
      className="relative flex w-37.5 flex-none snap-start flex-col rounded-[20px] bg-surface p-1.5 text-ink transition-shadow duration-(--duration-fast) hover:shadow-float lg:w-auto"
    >
      <span className="relative aspect-4/5 overflow-hidden rounded-lg bg-page">
        {product.image && <Picture src={product.image} className="object-cover" />}
        <span className="absolute start-2 top-2 rounded-[8px] bg-surface px-1.75 py-0.5 text-[11.5px] font-extrabold text-brand tabular-nums">
          <bdi dir="ltr">#{rank}</bdi>
        </span>
      </span>
      <span className="flex flex-col gap-1 px-1.5 pt-2 pb-1.5">
        <span className="line-clamp-2 min-h-[2lh] text-[13px] leading-[1.35] font-semibold">
          {keepLatinEnd(product.title)}
        </span>
        <span className="flex items-center justify-between gap-2">
          {product.offer && (
            <Price cents={product.offer.priceCents} className="text-[15px] font-bold" />
          )}
          <Rating value={product.rating} />
        </span>
      </span>
    </Link>
  );
}

function Picture({ src, className }: { src: string; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
    <img src={src} alt="" loading="lazy" className={cn("size-full", className)} />
  );
}
