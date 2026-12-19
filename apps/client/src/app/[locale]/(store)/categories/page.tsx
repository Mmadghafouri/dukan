import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CategoriesSkeleton, CategoriesView } from "@/views/categories/categories-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CategoriesTab");
  return { title: `${t("title")} · Dukan` };
}

// Suspense: the open department is in the URL
export default function CategoriesPage() {
  return (
    <Suspense fallback={<CategoriesSkeleton />}>
      <CategoriesView />
    </Suspense>
  );
}
