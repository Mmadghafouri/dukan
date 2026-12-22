import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PaymentStep } from "@/views/checkout/payment-step";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CheckoutPage");
  return { title: `${t("paymentTitle")} · Dukan` };
}

export default function Page() {
  return <PaymentStep />;
}
