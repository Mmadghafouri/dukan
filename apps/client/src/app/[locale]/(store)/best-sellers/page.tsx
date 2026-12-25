import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ProductListSkeleton, ProductListView } from "@/views/product-list/product-list-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Presets");
  return { title: `${t("best")} · Dukan` };
}

// Suspense: the list reads its filters from the URL
export default function BestSellersPage() {
  return (
    <Suspense fallback={<ProductListSkeleton />}>
      <ProductListView preset="best" />
    </Suspense>
  );
}
