import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QuestionsView } from "@/views/seller/questions-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("pages.questions")} · Dukan` };
}

export default function QuestionsPage() {
  return <QuestionsView />;
}
