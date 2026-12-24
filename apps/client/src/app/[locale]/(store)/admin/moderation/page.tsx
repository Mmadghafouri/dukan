import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModerationView } from "@/views/admin/moderation-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.moderation")} · Dukan` };
}

export default function Page() {
  return <ModerationView />;
}
