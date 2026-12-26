"use client";

import { ArrowDown, ArrowUp, ChevronRight, Clock, Star, TrendingUp, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Avatar } from "@/components/avatar";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { useCountdown, useHome, type HomeContent } from "@/modules/home/use-home";
import { useForgetSearch, useSearchHistory, useSuggestions } from "@/modules/search/use-search";
import { chipClass } from "@/ui/chip";
import { Skeleton } from "@/ui/skeleton";

export const searchPath = (q: string) => `/search?q=${encodeURIComponent(q)}`;

// Mobile: white cards on the page grey (M-Search). Desktop: columns of one floating panel (S-Search).
const card = "flex min-w-0 flex-col max-md:rounded-3xl max-md:bg-surface max-md:p-4";
const row =
  "flex min-w-0 items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-ink transition-colors duration-(--duration-fast) hover:bg-page focus-visible:bg-page max-md:min-h-12 max-md:gap-3 max-md:rounded-none max-md:border-t max-md:border-line-divider max-md:px-0 max-md:hover:bg-transparent";
const groupTitle =
  "mb-1.5 px-2.5 text-[11.5px] font-bold tracking-[.08em] text-text-label uppercase max-md:px-0 max-md:text-[12.5px] max-md:font-extrabold rtl:tracking-normal";

/**
 * What the search box opens: recent and popular searches while it is empty, then the matches
 * grouped. Arrow keys move between the elements marked `data-row`.
 */
export function SearchPanel({
  words,
  onSearch,
  onNavigate,
}: {
  words: string;
  /** Runs one of the listed searches. */
  onSearch: (q: string) => void;
  /** A link was opened. */
  onNavigate: () => void;
}) {
  return words ? (
    <Suggestions words={words} onSearch={onSearch} onNavigate={onNavigate} />
  ) : (
    <History onSearch={onSearch} onNavigate={onNavigate} />
  );
}

function History({
  onSearch,
  onNavigate,
}: {
  onSearch: (q: string) => void;
  onNavigate: () => void;
}) {
  const t = useTranslations("Search");
  const locale = useLocale() as Locale;
  const { data: history, isError } = useSearchHistory();
  const { data: home } = useHome();
  const forget = useForgetSearch();
  const recent = history?.recent ?? [];

  return (
    <div
      className={cn(
        "flex flex-col gap-3 md:grid md:gap-6 md:p-5",
        recent.length > 0 && "@2xl:grid-cols-[1fr_1.2fr]",
      )}
    >
      {recent.length > 0 && (
        <section className={card}>
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold max-md:text-base max-md:font-extrabold">
              {t("recent")}
            </h2>
            <button
              type="button"
              onClick={() => forget(undefined)}
              className="cursor-pointer rounded-sm text-[12.5px] font-semibold text-brand-text max-md:h-11 max-md:text-[13.5px] max-md:font-bold"
            >
              {t("clearAll")}
            </button>
          </div>
          <ul>
            {recent.map((q) => (
              <li key={q} className="flex items-center max-md:border-t max-md:border-line-divider">
                <Link
                  data-row
                  href={searchPath(q)}
                  onClick={() => onSearch(q)}
                  className={cn(row, "flex-1 max-md:border-0")}
                >
                  <Clock
                    className="size-4.5 flex-none text-text-label"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                  <bdi className="truncate">{q}</bdi>
                </Link>
                <button
                  type="button"
                  aria-label={t("remove", { q })}
                  onClick={() => forget(q)}
                  className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-full text-text-label hover:text-ink"
                >
                  <X className="size-3.5 max-md:size-4" strokeWidth={2} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex min-w-0 flex-col gap-3 md:gap-4.5">
        <section className={cn(card, "gap-3")}>
          <h2 className="flex items-center gap-2 text-sm font-bold max-md:text-base max-md:font-extrabold">
            <TrendingUp className="size-4.5 text-brand" strokeWidth={2} aria-hidden />
            {t("popular")}
          </h2>
          {isError && <p className="text-[13px] text-text-label">{t("failed")}</p>}
          <div className="flex flex-wrap gap-2">
            {history
              ? history.popular.slice(0, 6).map((q, i) => (
                  <Link
                    key={q}
                    data-row
                    href={searchPath(q)}
                    onClick={() => onSearch(q)}
                    className={cn(chipClass, "h-9 max-w-full gap-2 px-3.5 text-ink max-md:h-10")}
                  >
                    <b className="text-brand tabular-nums">{formatNumber(i + 1, locale)}</b>
                    <span className="truncate">{q}</span>
                  </Link>
                ))
              : !isError &&
                Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-9 w-28 rounded-full max-md:h-10" />
                ))}
          </div>
        </section>
        {home?.flashDeals && <DealsLink deals={home.flashDeals} onNavigate={onNavigate} />}
      </div>
    </div>
  );
}

function DealsLink({
  deals,
  onNavigate,
}: {
  deals: NonNullable<HomeContent["flashDeals"]>;
  onNavigate: () => void;
}) {
  const t = useTranslations("Search");
  const { over, days, parts, text } = useCountdown(deals.endsAt);
  const most = Math.max(
    ...deals.products.map(({ offer }) =>
      offer?.compareAtCents ? 1 - offer.priceCents / offer.compareAtCents : 0,
    ),
  );
  if (over) return null;
  return (
    <Link
      data-row
      href="/deals"
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-lg bg-brand-tint p-3.5 text-[13px] leading-[1.4] text-ink max-md:rounded-[20px]"
    >
      <span className="flex size-10 flex-none items-center justify-center rounded-md bg-brand text-surface">
        <TrendingUp className="size-5" strokeWidth={2} aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b>
          {t.rich("dealsEnd", {
            time: () => (
              <bdi dir={days ? undefined : "ltr"} className="tabular-nums">
                {days ? text : parts.slice(0, 2).join(":")}
              </bdi>
            ),
          })}
        </b>
        {most > 0 && (
          <span className="text-text-label">
            {t.rich("upTo", {
              percent: () => (
                <bdi dir="ltr">
                  <Count value={most} options={{ style: "percent" }} />
                </bdi>
              ),
            })}
          </span>
        )}
      </span>
      <ChevronRight
        className="size-4.5 flex-none text-brand rtl:-scale-x-100"
        strokeWidth={2}
        aria-hidden
      />
    </Link>
  );
}

function Suggestions({
  words,
  onSearch,
  onNavigate,
}: {
  words: string;
  onSearch: (q: string) => void;
  onNavigate: () => void;
}) {
  const t = useTranslations("Search");
  const locale = useLocale() as Locale;
  const { data, isError, stale } = useSuggestions(words);
  const items = (count: number) => t("items", { count, n: formatNumber(count, locale) });

  if (isError) return <p className="p-5 text-sm text-text-label">{t("failed")}</p>;
  if (!data) return <SuggestionsSkeleton />;

  const { products, total, categories, brands, stores } = data;
  const empty = !products.length && !categories.length && !brands.length && !stores.length;
  // An empty answer for the last words says nothing about these ones (QA N1)
  if (empty && stale) return <SuggestionsSkeleton />;
  if (empty) {
    return (
      <p role="status" className="flex flex-col gap-1 p-5 text-sm">
        <b>{t("none", { q: words })}</b>
        <span className="text-text-label">{t("noneText")}</span>
      </p>
    );
  }
  // With products in it, a category or brand opens those; a name match alone opens its own page
  const within = (filter: "category" | "brand", slug: string, count: number) =>
    count
      ? `${searchPath(words)}&${filter}=${slug}`
      : `/${filter === "category" ? "c" : "b"}/${slug}`;

  return (
    <>
      {/* The last words' matches stay, dimmed, while these words load (QA N1) */}
      <div
        aria-busy={stale}
        className={cn(
          "flex flex-col gap-3 transition-opacity duration-(--duration-fast) md:grid md:gap-4 md:p-3.5 @2xl:grid-cols-[1.4fr_1fr]",
          stale && "opacity-50",
        )}
      >
        {products.length > 0 && (
          <section className={card}>
            <h2 className={groupTitle}>{t("products")}</h2>
            <ul>
              {products.map((product) => (
                <li key={product.slug}>
                  <Link
                    data-row
                    href={`/p/${product.slug}`}
                    onClick={onNavigate}
                    className={cn(row, "gap-3 max-md:min-h-16 md:rounded-md")}
                  >
                    <span className="size-12 flex-none overflow-hidden rounded-sm bg-page max-md:size-13 max-md:rounded-lg">
                      {product.image && (
                        // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
                        <img src={product.image} alt="" className="size-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate max-md:text-[13.5px]">
                        <Match text={product.title} words={words} />
                      </span>
                      <ProductLine product={product} />
                    </span>
                    {product.offer && (
                      <Price cents={product.offer.priceCents} className="font-bold" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              data-row
              href={searchPath(words)}
              onClick={() => onSearch(words)}
              className="mx-2.5 mt-2 flex items-center gap-1 self-start rounded-sm text-[13.5px] font-bold text-brand-text max-md:mx-0 max-md:h-11 max-md:w-full max-md:justify-center max-md:rounded-lg max-md:bg-soft max-md:text-sm max-md:text-ink"
            >
              <span className="line-clamp-1">
                {t("seeAll", { n: formatNumber(total, locale), q: words })}
              </span>
              <ChevronRight
                className="size-4 flex-none rtl:-scale-x-100"
                strokeWidth={2}
                aria-hidden
              />
            </Link>
          </section>
        )}
        <div className="flex min-w-0 flex-col gap-3 md:gap-3.5 @2xl:border-s @2xl:border-line-divider @2xl:ps-4">
          {categories.length > 0 && (
            <section className={card}>
              <h2 className={groupTitle}>{t("categories")}</h2>
              {categories.map(({ slug, name, count }) => (
                <Link
                  key={slug}
                  data-row
                  href={within("category", slug, count)}
                  onClick={onNavigate}
                  className={cn(row, "justify-between")}
                >
                  <b className="truncate">{name}</b>
                  {count > 0 && (
                    <span className="flex-none text-xs text-text-label">{items(count)}</span>
                  )}
                </Link>
              ))}
            </section>
          )}
          {brands.length > 0 && (
            <section className={card}>
              <h2 className={groupTitle}>{t("brands")}</h2>
              {brands.map(({ slug, name, count }) => (
                <Link
                  key={slug}
                  data-row
                  href={within("brand", slug, count)}
                  onClick={onNavigate}
                  className={row}
                >
                  <span
                    aria-hidden
                    className="flex size-8.5 flex-none items-center justify-center rounded-sm bg-navy text-[13px] font-extrabold text-surface"
                  >
                    {name[0]}
                  </span>
                  <b className="truncate">{name}</b>
                  {count > 0 && (
                    <span className="flex-none text-[12.5px] text-text-label">{items(count)}</span>
                  )}
                </Link>
              ))}
            </section>
          )}
          {stores.length > 0 && (
            <section className={card}>
              <h2 className={groupTitle}>{t("sellers")}</h2>
              {stores.map(({ slug, name, logo, rating, count }) => (
                <Link key={slug} data-row href={`/s/${slug}`} onClick={onNavigate} className={row}>
                  <Avatar name={name} url={logo ?? null} className="size-8.5 text-xs" />
                  <b className="truncate">{name}</b>
                  <span className="flex flex-none items-center gap-1 text-[12.5px] text-text-label">
                    <Star className="size-3 fill-amber text-amber" aria-hidden />
                    <Count value={rating} options={{ minimumFractionDigits: 1 }} />
                    {count > 0 && <> · {items(count)}</>}
                  </span>
                </Link>
              ))}
            </section>
          )}
        </div>
      </div>
      <p className="flex gap-4 border-t border-line-divider px-5 py-2.5 text-xs text-text-label max-md:hidden">
        <span className="flex items-center gap-1">
          <ArrowUp className="size-3" aria-hidden />
          <ArrowDown className="size-3" aria-hidden />
          {t("move")}
        </span>
        <span>
          {t("enter")} {t("open")}
        </span>
        <span>
          {t("esc")} {t("toClose")}
        </span>
      </p>
    </>
  );
}

// "5 sellers · Used from $640"
function ProductLine({ product }: { product: components["schemas"]["ProductCard"] }) {
  const t = useTranslations("Product");
  const locale = useLocale() as Locale;
  const { offer, sellerCount, usedFromCents } = product;
  return (
    <span className="block truncate text-xs text-text-label">
      {offer?.inStock
        ? t("sellers", { count: sellerCount, n: formatNumber(sellerCount, locale) })
        : t("soldOut")}
      {usedFromCents !== undefined && (
        <> · {t.rich("usedFrom", { price: () => <Price cents={usedFromCents} /> })}</>
      )}
    </span>
  );
}

// The typed words in bold, where the name has them
function Match({ text, words }: { text: string; words: string }) {
  const at = text.toLowerCase().indexOf(words.toLowerCase());
  if (at < 0) return text;
  const end = at + words.length;
  return (
    <>
      {text.slice(0, at)}
      <b>{text.slice(at, end)}</b>
      {text.slice(end)}
    </>
  );
}

function SuggestionsSkeleton() {
  return (
    <div className="flex flex-col gap-3 max-md:rounded-3xl max-md:bg-surface max-md:p-4 md:grid md:gap-4 md:p-5 @2xl:grid-cols-[1.4fr_1fr]">
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
      <div className="flex flex-col gap-3 max-md:hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
    </div>
  );
}
