import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardView } from "@/views/admin/dashboard-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.dashboard")} · Dukan` };
}

export default function Page() {
  return <DashboardView />;
}
