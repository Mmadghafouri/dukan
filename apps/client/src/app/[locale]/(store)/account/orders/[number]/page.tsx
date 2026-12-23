import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { OrderView } from "@/views/orders/order-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/account/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  const t = await getTranslations("Orders");
  return { title: `${t("orderTitle")} ${number} · Dukan` };
}

export default function OrderPage({ params }: PageProps<"/[locale]/account/orders/[number]">) {
  return (
    <Suspense>
      {params.then(({ number }) => (
        <OrderView key={number} number={number} />
      ))}
    </Suspense>
  );
}
