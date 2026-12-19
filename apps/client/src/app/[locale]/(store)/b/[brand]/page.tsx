import { Suspense } from "react";
import { ProductListSkeleton, ProductListView } from "@/views/product-list/product-list-view";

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
