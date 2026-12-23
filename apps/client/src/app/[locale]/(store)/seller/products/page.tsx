import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductsView } from "@/views/seller/products-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.products")} · Dukan` };
}

export default function ProductsPage() {
  return <ProductsView />;
}
