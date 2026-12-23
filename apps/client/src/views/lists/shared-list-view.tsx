"use client";

import { Heart } from "lucide-react";
import { notFound } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Crumbs } from "@/components/crumbs";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { useSharedList } from "@/modules/lists/use-lists";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { listPage } from "@/views/product-list/product-list-view";
import { ListItems } from "./list-items";

/** A list opened from its private link, read-only, in the Favorite lists pattern. */
export function SharedListView({ token }: { token: string }) {
  const t = useTranslations("Lists");
  const locale = useLocale() as Locale;
  const { data: list } = useSharedList(token);

  if (list === null) notFound();
  if (!list) return <SharedListSkeleton />;
  const count = list.items.length;

  return (
    <main className={listPage}>
      <Crumbs page={list.name} />
      <div className="max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
          {list.name}
        </h1>
        <p className="mt-1.5 text-sm text-text-label tabular-nums max-md:mt-0 max-md:text-[12.5px]">
          {t("sharedBy", {
            owner: list.owner,
            items: t("items", { count, n: formatNumber(count, locale) }),
          })}
        </p>
      </div>
      {count ? (
        <ListItems items={list.items} />
      ) : (
        <EmptyState
          icon={<Heart aria-hidden />}
          title={t("empty")}
          text={t("sharedEmpty")}
          action={null}
        />
      )}
    </main>
  );
}

export function SharedListSkeleton() {
  return (
    <main className={listPage}>
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-3.5 max-md:gap-2.5 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="aspect-3/5 rounded-lg max-md:rounded-[20px]" />
        ))}
      </div>
    </main>
  );
}
