import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RequestsView } from "@/views/admin/requests-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.requests")} · Dukan` };
}

export default function Page() {
  return <RequestsView />;
}
