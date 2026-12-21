import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitle } from "@/lib/page-title";
import { ProductSkeleton, ProductView } from "@/views/product/product-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/p/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  return pageTitle("/api/products/{slug}", locale, ({ title }) => title, decodeURIComponent(slug));
}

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
