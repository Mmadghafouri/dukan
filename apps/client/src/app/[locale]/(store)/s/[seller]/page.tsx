import { Suspense } from "react";
import { StoreSkeleton, StoreView } from "@/views/store/store-view";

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
