import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartView } from "@/views/cart/cart-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Cart");
  return { title: `${t("title")} · Dukan` };
}

export default function CartPage() {
  return <CartView />;
}
