"use client";

import { useTranslations } from "next-intl";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { SectionHead } from "@/components/section-head";
import { useProducts, type ProductsQuery } from "@/modules/catalog/use-catalog";

/** A titled row of four products: closest matches, popular right now. Hidden when there are none. */
export function ProductRow({
  title,
  note,
  href,
  query,
}: {
  title: string;
  note?: string;
  href: string;
  query: ProductsQuery;
}) {
  const t = useTranslations("Home");
  const { data, isError } = useProducts(query);
  if (isError || data?.total === 0) return null;
  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead title={title} note={note} href={href} link={t("viewAll")} />
      <div className="grid grid-cols-2 gap-3 md:gap-3.5 lg:grid-cols-4">
        {data
          ? data.products.slice(0, 4).map((p) => <ProductCard key={p.slug} product={p} />)
          : Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}
      </div>
    </section>
  );
}
