import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NotFoundView } from "@/views/not-found/not-found-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("NotFound");
  return { title: `${t("crumb")} · Dukan` };
}

export default function NotFound() {
  return <NotFoundView />;
}
