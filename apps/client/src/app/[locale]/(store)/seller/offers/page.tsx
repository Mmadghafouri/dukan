import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OffersView } from "@/views/seller/offers-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.offers")} · Dukan` };
}

export default function OffersPage() {
  return <OffersView />;
}
