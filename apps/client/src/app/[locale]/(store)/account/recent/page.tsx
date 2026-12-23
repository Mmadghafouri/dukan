import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RecentView } from "@/views/recent/recent-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("recent")} · Dukan` };
}

export default function RecentPage() {
  return <RecentView />;
}
