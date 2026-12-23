import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WalletView } from "@/views/wallet/wallet-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: `${t("wallet")} · Dukan` };
}

export default function WalletPage() {
  return <WalletView />;
}
