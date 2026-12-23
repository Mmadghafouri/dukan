import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { RequireAuth } from "@/modules/auth/require-auth";
import { InvoiceView } from "@/views/invoice/invoice-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/invoice/[number]">): Promise<Metadata> {
  const { number } = await params;
  const t = await getTranslations("Invoice");
  return { title: `${t("title")} ${number} · Dukan` };
}

// A page of its own, without the store's header and dock, so it prints as the invoice alone
export default function InvoicePage({ params }: PageProps<"/[locale]/invoice/[number]">) {
  return (
    <Suspense>
      <RequireAuth>
        {params.then(({ number }) => (
          <InvoiceView key={number} number={number} />
        ))}
      </RequireAuth>
    </Suspense>
  );
}
