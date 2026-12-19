"use client";

import { ListFilter, SearchX, SpellCheck, TextSearch } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Crumbs } from "@/components/crumbs";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useProducts } from "@/modules/catalog/use-catalog";
import { useDidYouMean, useRememberSearch, useSearchHistory } from "@/modules/search/use-search";
import { buttonVariants } from "@/ui/button";
import { chipClass } from "@/ui/chip";
import { ProductRow } from "@/widgets/product-row/product-row";
import { searchPath } from "@/widgets/search/search-panel";
import { AppliedChips, type useApplied } from "./applied-chips";

/** A search that finds nothing (A v2 · No search results, M-NoResults). */
export function NoResults({
  q,
  applied,
  clear,
}: {
  q: string;
  applied: ReturnType<typeof useApplied>;
  clear: () => void;
}) {
  const t = useTranslations("NoResults");
  const ts = useTranslations("Search");
  const locale = useLocale() as Locale;
  const filtered = applied.length > 0;
  const { data: meant = [] } = useDidYouMean(q);
  const { data: history } = useSearchHistory();
  const remember = useRememberSearch();
  const all = useProducts({}).data?.total;
  // The filters hid them; without filters nothing matches at all
  const { data: unfiltered } = useProducts({ q }, { enabled: filtered });
  const closest = filtered && unfiltered?.total !== 0;

  const tips = [
    {
      key: "spelling",
      Icon: SpellCheck,
      text: meant[0] ? t("spellingTry", { meant: meant[0], q }) : t("spellingText"),
    },
    { key: "words", Icon: TextSearch, text: t("wordsText") },
    ...(filtered ? [{ key: "filter", Icon: ListFilter, text: t("filterText") }] : []),
  ] as const;

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      <Crumbs page={ts("label")} />
      <section className="flex flex-col gap-4 rounded-3xl bg-surface p-5 md:gap-5.5 md:rounded-[20px] md:border md:border-line-card md:p-8">
        <div className="flex gap-3 md:gap-5">
          <span className="flex size-12 flex-none items-center justify-center rounded-[16px] bg-page md:size-16 md:rounded-[20px]">
            <SearchX className="size-5.5 md:size-7" strokeWidth={1.8} aria-hidden />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1 md:gap-2">
            <h1 className="text-[17px] leading-5.5 font-extrabold tracking-[-0.02em] wrap-anywhere md:text-[30px] md:leading-9 rtl:tracking-normal">
              {t("title", { q })}
            </h1>
            <p
              role="status"
              className="min-h-[1lh] text-[12.5px] text-text-label md:text-[15px] md:text-text-body"
            >
              {all !== undefined &&
                t(filtered ? "nothingFiltered" : "nothing", {
                  items: ts("items", { count: all, n: formatNumber(all, locale) }),
                })}
            </p>
            {meant.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 md:gap-2.5">
                <span className="text-[13.5px] text-text-body md:text-sm">{t("didYouMean")}</span>
                {meant.map((title, i) => (
                  <Link
                    key={title}
                    href={searchPath(title)}
                    onClick={() => remember(title)}
                    className={cn(
                      buttonVariants({ variant: i === 0 ? "red" : "soft", size: "44" }),
                      "h-10 max-w-full rounded-full px-4 max-md:rounded-full",
                    )}
                  >
                    <bdi className="truncate">{title}</bdi>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
        {filtered && (
          <div className="overflow-x-clip md:border-t md:border-line-divider md:pt-4.5">
            <AppliedChips applied={applied} onClear={clear} />
          </div>
        )}
        <ul className={cn("grid md:gap-3", filtered ? "md:grid-cols-3" : "md:grid-cols-2")}>
          {tips.map(({ key, Icon, text }) => (
            <li
              key={key}
              className="flex gap-3 border-line-divider py-2.5 not-first:border-t md:rounded-[16px] md:bg-page md:p-4 md:not-first:border-0"
            >
              <span className="flex size-9 flex-none items-center justify-center rounded-md bg-page md:size-10 md:bg-surface">
                <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              </span>
              <span className="min-w-0 text-[13px] leading-[1.4] wrap-anywhere md:text-[13.5px]">
                <b className="block text-sm">{t(key)}</b>
                <span className="text-text-support">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      {closest && (
        <ProductRow
          title={t("closest")}
          note={t("closestText")}
          href={searchPath(q)}
          query={{ q }}
        />
      )}
      {/* Also under a row of closest matches that is not full */}
      {(!closest || (unfiltered && unfiltered.total < 4)) && (
        <ProductRow
          title={ts("popular")}
          href="/search?sort=best_selling"
          query={{ sort: "best_selling" }}
        />
      )}
      {!!history?.popular.length && (
        <section className="flex flex-col gap-3 md:hidden">
          <h2 className="text-lg font-extrabold">{t("popularSearches")}</h2>
          <div className="flex flex-wrap gap-2">
            {history.popular.slice(0, 6).map((words, i) => (
              <Link
                key={words}
                href={searchPath(words)}
                onClick={() => remember(words)}
                className={cn(chipClass, "h-10 max-w-full gap-2 text-ink max-md:h-10")}
              >
                <b className="text-brand tabular-nums">{formatNumber(i + 1, locale)}</b>
                <bdi className="truncate">{words}</bdi>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
