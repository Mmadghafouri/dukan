import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReviewStep } from "@/views/checkout/review-step";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CheckoutPage");
  return { title: `${t("reviewTitle")} · Dukan` };
}

export default function Page() {
  return <ReviewStep />;
}
