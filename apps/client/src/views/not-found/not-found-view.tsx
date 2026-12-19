"use client";

import { House, Package, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Crumbs } from "@/components/crumbs";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useCategories, useProducts } from "@/modules/catalog/use-catalog";
import { Button, buttonVariants } from "@/ui/button";
import { flat, tiles } from "@/views/home/categories-card";
import { ProductRow } from "@/widgets/product-row/product-row";
import { MobileSearch } from "@/widgets/search/mobile-search";
import { useSearchBox } from "@/widgets/search/use-search-box";

const SHOWN = ["phones", "laptops", "audio", "home", "fashion", "used"];

/** Page not found (A v2 · Page not found, M-404), also for a category, brand or store that is gone. */
export function NotFoundView() {
  const t = useTranslations("NotFound");
  const ts = useTranslations("Search");
  const { text, setText, onSubmit } = useSearchBox("");

  return (
    <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-6 overflow-x-clip px-5 pt-2 md:gap-7 md:px-8 md:pt-5 md:pb-10">
      <Crumbs page={t("crumb")} />
      <section className="grid items-center gap-3 rounded-3xl bg-surface px-5 py-6 max-md:text-center md:gap-10 md:rounded-[20px] md:border md:border-line-card md:p-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex min-w-0 flex-col gap-3 max-lg:order-1 md:gap-3.5">
          <span className="text-[12.5px] font-extrabold tracking-[.08em] text-brand uppercase max-md:hidden rtl:tracking-normal">
            {t("error")}
          </span>
          <h1 className="text-[22px] leading-7 font-extrabold tracking-[-0.02em] md:text-[40px] md:leading-[1.15] md:tracking-[-0.035em] rtl:tracking-normal">
            {t("title")}
          </h1>
          <p className="max-w-130 text-[13.5px] leading-normal text-text-support md:text-[15px] md:leading-relaxed">
            {t("text")}
          </p>
          <MobileSearch className="h-13 flex-none rounded-[16px] bg-soft px-4 text-[14.5px] md:hidden" />
          <form
            role="search"
            action="/search"
            onSubmit={onSubmit}
            className="flex max-w-140 gap-2 max-md:hidden"
          >
            <label className="flex h-13 min-w-0 flex-1 cursor-text items-center gap-2.5 rounded-lg border border-line-control px-4 focus-within:border-ink">
              <Search className="size-4.5 flex-none text-text-label" strokeWidth={2} aria-hidden />
              <input
                name="q"
                value={text}
                maxLength={100}
                enterKeyHint="search"
                aria-label={ts("label")}
                placeholder={ts("placeholder")}
                onChange={(e) => setText(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-text-label"
              />
            </label>
            <Button type="submit" size="52" className="rounded-lg">
              {ts("label")}
            </Button>
          </form>
          <div className="flex flex-wrap gap-2.5 max-md:flex-col">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "white" }),
                "max-md:h-13 max-md:bg-brand max-md:font-bold max-md:text-surface",
              )}
            >
              <House className="size-4.5 max-md:hidden" strokeWidth={1.8} aria-hidden />
              {t("goHome")}
            </Link>
            <Link
              href="/account/orders"
              className={cn(buttonVariants({ variant: "white" }), "max-md:hidden")}
            >
              <Package className="size-4.5" strokeWidth={1.8} aria-hidden />
              {t("track")}
            </Link>
          </div>
        </div>
        <EmptyBox label={t("emptyBox")} />
      </section>
      <Browse />
      <ProductRow
        title={ts("popular")}
        href="/search?sort=best_selling"
        query={{ sort: "best_selling" }}
      />
    </main>
  );
}

// An open, empty box. Drawn at desktop size and scaled down on mobile; it does not mirror.
function EmptyBox({ label }: { label: string }) {
  const part = "absolute start-1/2 top-1/2";
  return (
    <div aria-hidden className="relative mx-auto h-43 w-full max-w-110 md:h-80" dir="ltr">
      <div className="absolute inset-0 max-md:scale-60">
        <span className={cn(part, "-ms-35 -mt-35 size-70 rounded-full bg-page")} />
        <span className={cn(part, "-ms-18.75 -mt-7.5 h-30 w-37.5 rounded-lg bg-swatch-sand")} />
        <span
          className={cn(
            part,
            "-ms-20.5 -mt-15.5 h-10 w-37.5 origin-bottom-left -rotate-14 rounded-sm bg-swatch-sand brightness-90",
          )}
        />
        <span
          className={cn(part, "-ms-5.75 mt-5 h-2 w-11.5 rounded-full bg-swatch-sand brightness-80")}
        />
        <span
          className={cn(
            part,
            "ms-17 -mt-30 rotate-8 rounded-lg bg-brand px-4 py-2.5 text-[30px] leading-tight font-extrabold text-surface shadow-float",
          )}
        >
          404
        </span>
        <span
          dir="auto"
          className={cn(
            part,
            "-ms-45 mt-17 rounded-md bg-surface px-3 py-2 text-[12.5px] font-bold text-text-label shadow-float max-md:hidden",
          )}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

function Browse() {
  const t = useTranslations("NotFound");
  const tc = useTranslations("Categories");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const categories = flat(useCategories().data ?? []);
  const used = useProducts({ condition: ["used"], sort: "best_selling" }).data?.total;

  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="text-lg font-extrabold tracking-[-0.02em] md:text-2xl rtl:tracking-normal">
        {t("browse")}
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3.5 lg:grid-cols-6">
        {tiles
          .filter(({ key }) => SHOWN.includes(key))
          .map(({ key, slug, Icon }) => {
            const category = categories.find((c) => c.slug === slug);
            const count = slug ? category?.count : used;
            return (
              <li key={key} className="grid min-w-0">
                <Link
                  href={slug ? `/c/${slug}` : "/search?condition=used"}
                  className="flex flex-col gap-2 rounded-3xl bg-surface p-3.5 text-ink transition-colors duration-(--duration-fast) hover:border-brand/30 md:gap-2.5 md:rounded-[20px] md:border md:border-line-card md:p-4.5"
                >
                  <span className="flex size-10 items-center justify-center rounded-md bg-page md:size-11 md:rounded-lg">
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden />
                  </span>
                  <span>
                    <b className="block text-sm">{category?.name ?? tc(key)}</b>
                    <span className="block min-h-[1lh] text-[12.5px] text-text-label">
                      {count !== undefined &&
                        ts("items", { count, n: formatNumber(count, locale) })}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
      </ul>
    </section>
  );
}
