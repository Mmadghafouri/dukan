"use client";

import { Clock, History, Trash2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { SavedCard } from "@/components/saved-card";
import { formatDate } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { useForgetVisits, useVisits } from "@/modules/visits/use-visits";
import { Button, buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (time: number) => Math.floor(time / DAY);

/** "Today, 10:12", "Yesterday, 21:30" or "12 Dec"; UTC, like every date in the app. */
export function useWhen() {
  const t = useTranslations("Recent");
  const locale = useLocale() as Locale;
  return (iso: string) => {
    const days = dayOf(Date.now()) - dayOf(Date.parse(iso));
    const time = formatDate(iso, locale, { hour: "2-digit", minute: "2-digit" });
    if (days <= 0) return t("today", { time });
    if (days === 1) return t("yesterday", { time });
    return formatDate(iso, locale, { day: "numeric", month: "short" });
  };
}

/** Products opened in the last 30 days (A v2 · Recently viewed, M-Recent). */
export function RecentView() {
  const t = useTranslations("Recent");
  const { data: visits, isPending } = useVisits();
  const forget = useForgetVisits();
  const when = useWhen();
  const has = !!visits?.length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div className="max-md:flex max-md:w-full max-md:items-baseline max-md:justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:mt-0 max-md:text-[12.5px]">
            <span className="max-md:hidden">{t("subtitle")}</span>
            <span className="md:hidden">{t("lastDays")}</span>
          </p>
        </div>
        {has && (
          <Button
            variant="white"
            onClick={() => forget.mutate(undefined)}
            className="max-md:ms-auto max-md:h-8 max-md:border-0 max-md:bg-transparent max-md:px-0 max-md:text-[13px] max-md:font-bold max-md:text-brand"
          >
            <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
            {t("clearAll")}
          </Button>
        )}
      </div>

      {isPending ? (
        <div className="grid grid-cols-2 gap-3.5 max-md:gap-2.5 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-3/5 rounded-lg max-md:rounded-[20px]" />
          ))}
        </div>
      ) : has ? (
        <ul className="grid grid-cols-2 gap-3.5 max-md:gap-2.5 lg:grid-cols-4">
          <AnimatePresence initial={false} mode="popLayout">
            {visits.map(({ product, viewedAt }) => (
              <SavedCard
                key={product.slug}
                product={product}
                note={
                  <>
                    <Clock className="size-3.5 max-md:hidden" strokeWidth={1.8} aria-hidden />
                    <span className="max-md:hidden">{when(viewedAt)}</span>
                    <span className="md:hidden">{t("viewed", { when: when(viewedAt) })}</span>
                  </>
                }
                removeLabel={t("remove", { title: product.title })}
                onRemove={() => forget.mutate(product.slug)}
              />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <EmptyState
          icon={<History aria-hidden />}
          title={t("empty")}
          text={t("emptyText")}
          action={
            <Link href="/search" className={buttonVariants({ variant: "white" })}>
              {t("browse")}
            </Link>
          }
        />
      )}
      <p className="text-[12.5px] text-text-label max-md:hidden">{t("kept")}</p>
    </>
  );
}
