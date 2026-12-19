import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AboutView } from "@/views/about/about-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("About");
  return { title: `${t("title")} · Dukan` };
}

export default function AboutPage() {
  return <AboutView />;
}
