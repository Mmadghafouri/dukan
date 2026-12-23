import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WalletView } from "@/views/seller/wallet-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Seller");
  return { title: `${t("walletTitle")} · Dukan` };
}

export default function WalletPage() {
  return <WalletView />;
}
