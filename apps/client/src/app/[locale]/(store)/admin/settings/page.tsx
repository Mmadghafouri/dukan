import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SettingsView } from "@/views/admin/settings-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.settings")} · Dukan` };
}

export default function Page() {
  return <SettingsView />;
}
