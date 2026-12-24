import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CategoriesView } from "@/views/admin/categories-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("catalog.categories")} · Dukan` };
}

export default function Page() {
  return <CategoriesView />;
}
