import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ListsView } from "@/views/lists/lists-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("lists")} · Dukan` };
}

export default function ListsPage() {
  return <ListsView />;
}
