import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrdersView } from "@/views/admin/orders-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: `${t("pages.orders")} · Dukan` };
}

export default function Page() {
  return <OrdersView />;
}
