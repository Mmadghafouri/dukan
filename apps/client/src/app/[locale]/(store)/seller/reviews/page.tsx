import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReviewsView } from "@/views/seller/reviews-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.reviews")} · Dukan` };
}

export default function ReviewsPage() {
  return <ReviewsView />;
}
