import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SignInView } from "@/views/sign-in/sign-in-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignIn");
  return { title: `${t("signIn")} · Dukan` };
}

// Full screen, outside the store chrome (A v2 · Sign in, M-SignIn). Suspense: the view reads
// ?next= and ?error= from the URL, which is only known in the browser.
export default function SignInPage() {
  return (
    <Suspense>
      <SignInView />
    </Suspense>
  );
}
