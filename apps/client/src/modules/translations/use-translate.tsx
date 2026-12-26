"use client";

import { useMutation } from "@tanstack/react-query";
import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { notify } from "@/ui/toaster";

type Translation = components["schemas"]["Translation"];

/**
 * The Translate link under what buyers write (a review, question or answer). Shown when the text
 * is not known to be in the page's language. Pressed, it asks the server (which keeps each
 * translation, so DeepL sees a text once per language) and `translated` holds the result until
 * Show original. A language change clears it, since it was made for the page it was pressed on.
 */
export function useTranslate(
  kind: "review" | "question" | "answer",
  id: string,
  lang: Locale | undefined,
) {
  const t = useTranslations("Engage");
  const names = useTranslations("Header");
  const locale = useLocale() as Locale;
  const [shown, setShown] = useState<{ locale: Locale; data: Translation }>();
  const translate = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST("/api/translations", { body: { kind, id } });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => setShown({ locale, data }),
    onError: () => notify.error(t("translateFailed")),
  });
  const translated = shown?.locale === locale ? shown.data : undefined;

  const control =
    lang === locale ? null : (
      <span className="flex flex-wrap items-center gap-x-2 text-xs text-text-label">
        <button
          type="button"
          aria-busy={translate.isPending}
          onClick={() => (translated ? setShown(undefined) : translate.mutate())}
          className="flex min-h-8 cursor-pointer items-center gap-1 font-semibold text-text-support hover:text-ink aria-busy:cursor-wait aria-busy:opacity-60 max-md:min-h-10"
        >
          <Languages className="size-3.5" strokeWidth={1.8} aria-hidden />
          {translate.isPending ? t("translating") : translated ? t("showOriginal") : t("translate")}
        </button>
        {translated?.from && translated.from !== locale && (
          <span>{t("translatedFrom", { language: names(translated.from) })}</span>
        )}
      </span>
    );

  return { translated, control };
}
