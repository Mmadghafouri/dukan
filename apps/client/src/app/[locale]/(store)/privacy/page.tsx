import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoView } from "@/views/info/info-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Info.privacy");
  return { title: `${t("title")} · Dukan` };
}

export default function PrivacyPage() {
  return <InfoView page="privacy" />;
}
