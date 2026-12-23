import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RequestsView } from "@/views/requests/requests-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("requests")} · Dukan` };
}

export default function RequestsPage() {
  return <RequestsView />;
}
