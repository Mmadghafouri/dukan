import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MyQuestionsView } from "@/views/my-questions/my-questions-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("questions")} · Dukan` };
}

export default function MyQuestionsPage() {
  return <MyQuestionsView />;
}
