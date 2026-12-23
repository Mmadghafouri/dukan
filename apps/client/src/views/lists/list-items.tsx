"use client";

import { AnimatePresence } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Price } from "@/components/price";
import { SavedCard } from "@/components/saved-card";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { AddCardButton } from "@/modules/cart/add-to-cart";
import type { ListDetail } from "@/modules/lists/use-lists";

type Item = ListDetail["items"][number];

const pill = "rounded-full px-2.25 py-1 text-[11.5px] font-bold";

/** What changed since the product was saved: price down or up, back in stock, few left. */
function Change({ item }: { item: Item }) {
  const t = useTranslations("Lists");
  const locale = useLocale() as Locale;
  const { priceChangeCents: cents, backInStock, product } = item;
  const offer = product.offer;
  if (cents && cents < 0) {
    return (
      <span className={cn(pill, "bg-success-tint text-success-text")}>
        {t.rich("priceDown", { price: () => <Price cents={-cents} /> })}
      </span>
    );
  }
  if (cents && cents > 0) {
    return (
      <span className={cn(pill, "bg-peach text-peach-text")}>
        {t.rich("priceUp", { price: () => <Price cents={cents} /> })}
      </span>
    );
  }
  if (backInStock)
    return <span className={cn(pill, "bg-navy-tint text-navy-text")}>{t("back")}</span>;
  if (offer?.inStock && offer.stock < 5) {
    return (
      <span className={cn(pill, "bg-peach text-peach-text")}>
        {t("fewLeft", { n: formatNumber(offer.stock, locale) })}
      </span>
    );
  }
  return null;
}

/** A list's products, four in a row on desktop, two on mobile; read-only without `onRemove`. */
export function ListItems({
  items,
  onRemove,
}: {
  items: Item[];
  onRemove?: (product: string) => void;
}) {
  const t = useTranslations("Lists");
  return (
    <ul className="grid grid-cols-2 gap-3.5 max-md:gap-2.5 lg:grid-cols-4">
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((item) => {
          const { product } = item;
          const offer = product.offer;
          return (
            <SavedCard
              key={product.slug}
              product={product}
              badge={<Change item={item} />}
              removeLabel={t("remove", { title: product.title })}
              onRemove={onRemove && (() => onRemove(product.slug))}
              action={
                offer?.inStock ? (
                  <AddCardButton offer={offer} className="max-md:hidden" />
                ) : (
                  <span className="text-xs text-text-label">{t("soldOut")}</span>
                )
              }
            />
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
