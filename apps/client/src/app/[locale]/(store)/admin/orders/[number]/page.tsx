import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { OrderView } from "@/views/admin/order-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/admin/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  const t = await getTranslations("Admin");
  return { title: `${t("orderTitle", { number })} · Dukan` };
}

export default function Page({ params }: PageProps<"/[locale]/admin/orders/[number]">) {
  return (
    <Suspense>
      {params.then(({ number }) => (
        <OrderView key={number} number={number} />
      ))}
    </Suspense>
  );
}
