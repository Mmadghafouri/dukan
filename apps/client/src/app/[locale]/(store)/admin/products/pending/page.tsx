import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PendingView } from "@/views/admin/pending-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("catalog.pending")} · Dukan` };
}

export default function Page() {
  return <PendingView />;
}
