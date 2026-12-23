import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StoreView } from "@/views/seller/store-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.store")} · Dukan` };
}

export default function StorePage() {
  return <StoreView />;
}
