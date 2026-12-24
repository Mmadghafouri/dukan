import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DiscountsView } from "@/views/admin/discounts-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.discounts")} · Dukan` };
}

export default function Page() {
  return <DiscountsView />;
}
