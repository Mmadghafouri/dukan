"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useState } from "react";
import { BrandTile } from "@/components/brand-tile";
import { CompactCard } from "@/components/compact-card";
import { Price } from "@/components/price";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { Rating } from "@/components/rating";
import { api } from "@/lib/api";
import { useBrands } from "@/modules/catalog/use-catalog";
import { Button } from "@/ui/button";

// Best sellers from the API; skeletons until they arrive
export function ProductsDemo() {
  const { data: products } = useQuery({
    queryKey: ["products", useLocale(), "best_selling"],
    queryFn: async () => {
      const { data } = await api.GET("/api/products", {
        params: { query: { sort: "best_selling" } },
      });
      if (!data) throw new Error("GET /api/products failed");
      return data.products;
    },
  });
  const { data: brands = [] } = useBrands();
  const [cents, setCents] = useState(49850);

  return (
    <>
      <div className="-mx-5 grid grid-cols-2 gap-3 bg-page p-5 md:mx-0 md:rounded-lg lg:grid-cols-5">
        {products
          ? products.slice(0, 10).map((p) => <ProductCard key={p.slug} product={p} />)
          : Array.from({ length: 10 }, (_, i) => <ProductCardSkeleton key={i} />)}
      </div>
      <div className="-mx-5 grid grid-cols-1 gap-3 bg-page p-5 sm:grid-cols-2 md:mx-0 md:rounded-lg lg:grid-cols-4">
        {products?.slice(0, 4).map(({ offer, ...p }) => (
          <CompactCard key={p.slug} product={{ ...p, priceCents: offer?.priceCents }} />
        ))}
      </div>
      <div className="-mx-5 flex [scrollbar-width:none] gap-2.5 overflow-x-auto bg-page p-5 md:mx-0 md:rounded-lg">
        {brands.slice(0, 8).map((b) => (
          <BrandTile key={b.slug} brand={b} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Price cents={cents} className="text-2xl font-extrabold" />
        <Button variant="soft" onClick={() => setCents((c) => (c === 49850 ? 24850 : 49850))}>
          Roll price
        </Button>
        <Rating value={4.7} count={2148} />
      </div>
    </>
  );
}
