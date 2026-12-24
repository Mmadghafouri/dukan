import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UsersView } from "@/views/admin/users-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.users")} · Dukan` };
}

export default function Page() {
  return <UsersView />;
}
