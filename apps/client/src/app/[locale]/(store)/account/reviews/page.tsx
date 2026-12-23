import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MyReviewsView } from "@/views/my-reviews/my-reviews-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("reviews")} · Dukan` };
}

export default function MyReviewsPage() {
  return <MyReviewsView />;
}
