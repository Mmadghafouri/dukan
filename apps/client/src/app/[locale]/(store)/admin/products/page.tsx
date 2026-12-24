import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductsView } from "@/views/admin/products-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("catalog.products")} · Dukan` };
}

export default function Page() {
  return <ProductsView />;
}
