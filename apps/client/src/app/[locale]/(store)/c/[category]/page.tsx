import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitle } from "@/lib/page-title";
import { ProductListSkeleton, ProductListView } from "@/views/product-list/product-list-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/c/[category]">): Promise<Metadata> {
  const { locale, category } = await params;
  return pageTitle("/api/categories", locale, ({ categories }) => {
    const find = (nodes: typeof categories): string | undefined => {
      for (const node of nodes) {
        const name = node.slug === category ? node.name : find(node.children);
        if (name) return name;
      }
    };
    return find(categories);
  });
}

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
