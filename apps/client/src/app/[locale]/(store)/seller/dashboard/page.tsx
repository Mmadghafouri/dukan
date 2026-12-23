import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardView } from "@/views/seller/dashboard-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.dashboard")} · Dukan` };
}

export default function DashboardPage() {
  return <DashboardView />;
}
