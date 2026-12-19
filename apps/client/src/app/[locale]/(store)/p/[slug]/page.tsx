import { Suspense } from "react";
import { ProductSkeleton, ProductView } from "@/views/product/product-view";

// Suspense: the product and the condition are only known from the URL
export default function ProductPage({ params }: PageProps<"/[locale]/p/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      {params.then(({ slug }) => {
        // A product named in Persian or Arabic has those letters in its slug
        const decoded = decodeURIComponent(slug);
        return <ProductView key={decoded} slug={decoded} />;
      })}
    </Suspense>
  );
}
