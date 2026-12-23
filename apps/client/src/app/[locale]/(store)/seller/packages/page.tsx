import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PackagesView } from "@/views/seller/packages-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.packages")} · Dukan` };
}

export default function PackagesPage() {
  return <PackagesView />;
}
