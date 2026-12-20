import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitle } from "@/lib/page-title";
import { StoreSkeleton, StoreView } from "@/views/store/store-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/s/[seller]">): Promise<Metadata> {
  const { locale, seller } = await params;
  return pageTitle("/api/stores/{slug}", locale, ({ name }) => name, decodeURIComponent(seller));
}

// Suspense: the store and the filters are only known from the URL
export default function StorePage({ params }: PageProps<"/[locale]/s/[seller]">) {
  return (
    <Suspense fallback={<StoreSkeleton />}>
      {params.then(({ seller }) => {
        // A store named in Persian or Arabic has those letters in its slug
        const slug = decodeURIComponent(seller);
        return <StoreView key={slug} slug={slug} />;
      })}
    </Suspense>
  );
}
