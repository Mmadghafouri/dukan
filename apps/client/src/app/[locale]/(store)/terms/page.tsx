import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoView } from "@/views/info/info-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Info.terms");
  return { title: `${t("title")} · Dukan` };
}

export default function TermsPage() {
  return <InfoView page="terms" />;
}
