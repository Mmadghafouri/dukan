import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SellView } from "@/views/requests/sell-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("becomeSeller")} · Dukan` };
}

export default function SellPage() {
  return <SellView />;
}
