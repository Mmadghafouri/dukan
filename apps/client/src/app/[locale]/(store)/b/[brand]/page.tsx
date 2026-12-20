import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitle } from "@/lib/page-title";
import { ProductListSkeleton, ProductListView } from "@/views/product-list/product-list-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/b/[brand]">): Promise<Metadata> {
  const { locale, brand } = await params;
  return pageTitle(
    "/api/brands",
    locale,
    ({ brands }) => brands.find(({ slug }) => slug === brand)?.name,
  );
}

// Suspense: the brand and the filters are only known from the URL
export default function BrandPage({ params }: PageProps<"/[locale]/b/[brand]">) {
  return (
    <Suspense fallback={<ProductListSkeleton />}>
      {params.then(({ brand }) => (
        <ProductListView key={brand} brand={brand} />
      ))}
    </Suspense>
  );
}
