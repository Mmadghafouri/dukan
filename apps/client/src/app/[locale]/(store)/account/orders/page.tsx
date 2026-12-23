import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrdersView } from "@/views/orders/orders-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Orders");
  return { title: `${t("title")} · Dukan` };
}

export default function OrdersPage() {
  return <OrdersView />;
}
