import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TypesView } from "@/views/admin/types-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("catalog.types")} · Dukan` };
}

export default function Page() {
  return <TypesView />;
}
