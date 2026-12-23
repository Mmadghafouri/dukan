import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddressStep } from "@/views/checkout/address-step";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CheckoutPage");
  return { title: `${t("addressTitle")} · Dukan` };
}

export default function Page() {
  return <AddressStep />;
}
