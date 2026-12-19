import { Suspense } from "react";
import { ProductListSkeleton, ProductListView } from "@/views/product-list/product-list-view";

// Suspense: the category and the filters are only known from the URL
export default function CategoryPage({ params }: PageProps<"/[locale]/c/[category]">) {
  return (
    <Suspense fallback={<ProductListSkeleton />}>
      {params.then(({ category }) => (
        <ProductListView key={category} category={category} />
      ))}
    </Suspense>
  );
}
