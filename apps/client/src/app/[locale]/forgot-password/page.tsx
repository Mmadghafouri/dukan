import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordView } from "@/views/forgot-password/forgot-password-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ForgotPassword");
  return { title: `${t("title")} · Dukan` };
}

// Full screen like Sign in (M-Forgot and the reset part of A v2 · Sign in)
export default function ForgotPasswordPage() {
  return <ForgotPasswordView />;
}
