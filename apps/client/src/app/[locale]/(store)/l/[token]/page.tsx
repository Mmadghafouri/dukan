import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { pageTitle } from "@/lib/page-title";
import { SharedListSkeleton, SharedListView } from "@/views/lists/shared-list-view";

// A private link: kept out of search engines. A token with no list is a 404 page (QA B13).
export async function generateMetadata({
  params,
}: PageProps<"/[locale]/l/[token]">): Promise<Metadata> {
  const { locale, token } = await params;
  const t = await getTranslations("Lists");
  const title = await pageTitle("/api/lists/shared/{token}", locale, () => t("sharedTitle"), token);
  return { ...title, robots: { index: false } };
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
