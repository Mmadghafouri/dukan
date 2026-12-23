import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SharedListSkeleton, SharedListView } from "@/views/lists/shared-list-view";

// A private link: kept out of search engines
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Lists");
  return { title: `${t("sharedTitle")} · Dukan`, robots: { index: false } };
}

// Suspense: the token is only known from the URL
export default function SharedListPage({ params }: PageProps<"/[locale]/l/[token]">) {
  return (
    <Suspense fallback={<SharedListSkeleton />}>
      {params.then(({ token }) => (
        <SharedListView key={token} token={token} />
      ))}
    </Suspense>
  );
}
