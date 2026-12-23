import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddressesView } from "@/views/addresses/addresses-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("addresses")} · Dukan` };
}

export default function AddressesPage() {
  return <AddressesView />;
}
