import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoView } from "@/views/info/info-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Info.help");
  return { title: `${t("title")} · Dukan` };
}

export default function HelpPage() {
  return <InfoView page="help" />;
}
