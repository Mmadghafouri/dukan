import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ResultView } from "@/views/checkout/result-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Result");
  return { title: `${t("title")} · Dukan` };
}

// Suspense: the view reads ?order=, ?pi= or ?failed= from the URL
export default function ResultPage() {
  return (
    <Suspense>
      <ResultView />
    </Suspense>
  );
}
