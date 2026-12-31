"use client";

import { useQueries } from "@tanstack/react-query";
import { GitCompareArrows, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { Rating } from "@/components/rating";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { components } from "@/lib/api-types";
import { cn, keepLatinEnd } from "@/lib/utils";
import { AddToCartButton } from "@/modules/cart/add-to-cart";
import { productQuery } from "@/modules/catalog/use-catalog";
import { MAX_COMPARE } from "@/modules/compare/compare-list";
import { useCompare } from "@/modules/compare/use-compare";
import { buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { Switch } from "@/ui/switch";
import { SpecValue } from "@/views/product/details";
import { compareRows, type Row } from "./rows";

type Product = components["schemas"]["Product"];

/** Up to 4 products of one type side by side (A · Table); phones show two at a time. */
export function CompareView() {
  const t = useTranslations("Compare");
  const locale = useLocale() as Locale;
  const { items, remove, clear } = useCompare();
  const queries = useQueries({ queries: items.map((i) => productQuery(locale, i.slug)) });
  const [onlyDiff, setOnlyDiff] = useState(false);
  const n = (x: number) => formatNumber(x, locale);

  if (!items.length) {
    return (
      <main className="mx-auto w-full max-w-320 px-4 py-10 md:px-8">
        <EmptyState
          icon={<GitCompareArrows strokeWidth={1.8} />}
          title={t("emptyTitle")}
          text={t("emptyText")}
          action={
            <Link href="/" className={buttonVariants({ size: "44" })}>
              {t("browse")}
            </Link>
          }
          className="mx-auto max-w-120"
        />
      </main>
    );
  }

  const loading = queries.some((q) => q.isPending);
  const products = queries.flatMap((q) => (q.data ? [q.data] : []));
  const { price, specs } = compareRows(products, {
    newFrom: t("newFrom"),
    usedFrom: t("usedFrom"),
    sellers: t("sellersRow"),
    rating: t("rating"),
  });
  const shownRows = (rows: Row[]) => (onlyDiff ? rows.filter((r) => !r.same) : rows);

  return (
    <main className="mx-auto w-full max-w-320 px-4 pt-5 pb-10 md:px-8 md:pt-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-[-0.02em] md:text-[34px]">
            {t("title")}
          </h1>
          <p className="mt-1 text-[14.5px] text-text-body">
            {t("count", { n: n(items.length), max: n(MAX_COMPARE) })} {t("bestNote")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-md bg-surface px-3.5 text-sm font-semibold md:border md:border-line-card">
            <Switch
              checked={onlyDiff}
              onCheckedChange={setOnlyDiff}
              className="h-6 w-10 [&>span]:size-4 [&>span]:data-checked:translate-x-4 rtl:[&>span]:data-checked:-translate-x-4"
            />
            {t("onlyDiff")}
          </label>
          <button
            type="button"
            onClick={clear}
            className={buttonVariants({ variant: "white", size: "44" })}
          >
            {t("clearAll")}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="mt-5 grid gap-4">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : (
        <>
          <Desktop
            products={products}
            sections={[
              [t("priceSection"), shownRows(price)],
              [t("specsSection"), shownRows(specs)],
            ]}
            remove={remove}
          />
          <Phone products={products} rows={[...shownRows(price), ...shownRows(specs)]} />
        </>
      )}
    </main>
  );
}

/** The best offer to add: the cheapest new one in stock, else the cheapest used one. */
function buyOffer(product: Product) {
  const inStock = (condition: "new" | "used") =>
    product.variants
      .flatMap((v) => v[condition])
      .filter((o) => o.stock > 0)
      .sort((a, b) => a.priceCents - b.priceCents)[0];
  return inStock("new") ?? inStock("used");
}

function Head({ product, remove }: { product: Product; remove?: (slug: string) => void }) {
  const t = useTranslations("Compare");
  const offer = buyOffer(product);
  const [image] = product.images;
  return (
    <div className="relative flex flex-col gap-2.5 max-md:gap-2">
      {remove && (
        <button
          type="button"
          aria-label={t("remove", { name: product.title })}
          onClick={() => remove(product.slug)}
          className="absolute end-1.5 top-1.5 z-1 flex size-8 cursor-pointer items-center justify-center rounded-full bg-surface shadow-[0_1px_3px_rgb(15_17_21/0.12)]"
        >
          <X className="size-4" strokeWidth={2} aria-hidden />
        </button>
      )}
      <Link
        href={`/p/${product.slug}`}
        className="flex h-37.5 items-center justify-center rounded-xl bg-page max-md:h-27.5 max-md:rounded-lg"
      >
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs, as on the product card
          <img src={image} alt="" className="size-4/5 object-contain" />
        )}
      </Link>
      <div>
        <span className="block text-[12.5px] text-text-label max-md:text-[11.5px]">
          {product.brand.name}
        </span>
        <Link
          href={`/p/${product.slug}`}
          className="line-clamp-2 text-base leading-snug font-bold max-md:text-sm"
        >
          {keepLatinEnd(product.title)}
        </Link>
      </div>
      {offer ? (
        <>
          <span className="flex flex-wrap items-baseline gap-2">
            <Price cents={offer.priceCents} className="text-xl font-extrabold max-md:text-[17px]" />
            {offer.compareAtCents && (
              <s className="text-[13px] text-text-label">
                <span className="sr-only">{t("oldPrice")} </span>
                <Price cents={offer.compareAtCents} />
              </s>
            )}
          </span>
          <AddToCartButton offer={offer} className="h-10 w-full text-sm" />
        </>
      ) : (
        <span className="text-sm font-semibold text-text-label">{t("soldOut")}</span>
      )}
    </div>
  );
}

const cell = "border-b border-line-divider px-4 py-3.5 text-start align-middle text-sm";

function BestTag() {
  const t = useTranslations("Compare");
  return (
    <span className="rounded-full bg-success-tint px-2 py-0.5 text-[11px] font-bold text-success-text">
      {t("best")}
    </span>
  );
}

function Value({ row, i }: { row: Row; i: number }) {
  const t = useTranslations("Compare");
  const tp = useTranslations("Product");
  const locale = useLocale() as Locale;
  const value = row.values[i];
  if (value === undefined) {
    return (
      <span className="text-text-label">
        <span aria-hidden>—</span>
        <span className="sr-only">{t("notListed")}</span>
      </span>
    );
  }
  return (
    <span className={cn("flex flex-wrap items-center gap-2", row.best.has(i) && "font-bold")}>
      {value.kind === "price" ? (
        <Price cents={value.cents} />
      ) : value.kind === "rating" ? (
        <Rating value={value.value} count={value.count} className="text-sm" />
      ) : value.kind === "count" ? (
        tp("sellers", { count: value.value, n: formatNumber(value.value, locale) })
      ) : (
        <SpecValue spec={value.spec} />
      )}
      {row.best.has(i) && <BestTag />}
    </span>
  );
}

/** One table for the products, then one per section, with the same columns (desktop). */
function Desktop({
  products,
  sections,
  remove,
}: {
  products: Product[];
  sections: [string, Row[]][];
  remove: (slug: string) => void;
}) {
  const t = useTranslations("Compare");
  const locale = useLocale() as Locale;
  const width = `${81 / products.length}%`;
  const table =
    "w-full table-fixed border-separate border-spacing-0 overflow-clip rounded-xl border border-line-card bg-surface [&_tr:last-child>*]:border-b-0";
  return (
    <div className="max-md:hidden">
      <table className={cn(table, "mt-5")}>
        <thead>
          <tr>
            <th
              scope="col"
              style={{ width: "19%" }}
              className={cn(cell, "align-bottom font-normal")}
            >
              <span className="flex flex-col gap-2.5 pb-1">
                <b className="text-base">
                  {t("productsCount", { n: formatNumber(products.length, locale) })}
                </b>
                <span className="text-[13px] leading-normal text-text-label">{t("upTo")}</span>
              </span>
            </th>
            {products.map((p) => (
              <th
                key={p.slug}
                scope="col"
                style={{ width }}
                className={cn(cell, "py-5 align-top font-normal")}
              >
                <Head product={p} remove={remove} />
              </th>
            ))}
          </tr>
        </thead>
      </table>
      {sections.map(
        ([title, rows]) =>
          rows.length > 0 && (
            <section key={title}>
              <h2 className="mt-7 mb-2.5 text-lg font-extrabold">{title}</h2>
              <table className={table}>
                <tbody>
                  {rows.map((row, r) => (
                    <tr key={row.key}>
                      <th
                        scope="row"
                        style={r === 0 ? { width: "19%" } : undefined}
                        className={cn(cell, "text-[13.5px] font-semibold text-text-body")}
                      >
                        {row.label}
                      </th>
                      {products.map((p, i) => (
                        <td key={p.slug} style={r === 0 ? { width } : undefined} className={cell}>
                          <Value row={row} i={i} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ),
      )}
    </div>
  );
}

/** Two products side by side, picked from the row of photos (phones). */
function Phone({ products, rows }: { products: Product[]; rows: Row[] }) {
  const t = useTranslations("Compare");
  const [pair, setPair] = useState<[number, number]>([0, 1]);
  // A removed product can leave the pair pointing past the end
  const [a, b] = pair.map((i) => Math.min(i, products.length - 1)) as [number, number];
  const shown = a === b ? [a] : [a, b];
  const pick = (i: number) => !shown.includes(i) && setPair([b, i]);

  return (
    <div className="mt-4 flex flex-col gap-3 md:hidden">
      {products.length > 2 && (
        <div>
          <p className="text-[12.5px] text-text-label">{t("pickTwo")}</p>
          <div className="mt-2 flex gap-2.5">
            {products.map((p, i) => (
              <button
                key={p.slug}
                type="button"
                aria-label={p.title}
                aria-pressed={shown.includes(i)}
                onClick={() => pick(i)}
                className={cn(
                  "flex size-15 cursor-pointer items-center justify-center rounded-[14px] transition-shadow duration-(--duration-fast)",
                  shown.includes(i)
                    ? "bg-surface shadow-[0_0_0_2px_var(--color-ink)]"
                    : "bg-surface/60",
                )}
              >
                {p.images[0] && (
                  // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs, as on the product card
                  <img src={p.images[0]} alt="" className="size-11 object-contain" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2.5">
        {shown.map((i) => (
          <div key={products[i]!.slug} className="min-w-0 flex-1 rounded-[18px] bg-surface p-3">
            <Head product={products[i]!} />
          </div>
        ))}
      </div>
      <div className="rounded-[18px] bg-surface px-3">
        {rows.map((row, r) => (
          <div key={row.key} className={cn("px-1 py-3", r > 0 && "border-t border-line-divider")}>
            <div className="mb-1.5 text-center text-[11.5px] font-semibold text-text-label">
              {row.label}
            </div>
            <div className="flex gap-2">
              {shown.map((i) => (
                <div key={i} className="flex min-w-0 flex-1 justify-center text-center text-sm">
                  <Value row={row} i={i} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
