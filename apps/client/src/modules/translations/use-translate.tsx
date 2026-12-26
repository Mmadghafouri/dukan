"use client";

import { Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { components } from "@/lib/api-types";

type Translation = components["schemas"]["Translation"];

/**
 * What buyers wrote comes translated into the page's language when it was written in another one
 * (the server keeps each translation). It shows translated, with a line saying so and a Show
 * original link; `translated` is undefined while the original shows, or when there is none.
 */
export function useTranslate(translation: Translation | undefined) {
  const t = useTranslations("Engage");
  const names = useTranslations("Header");
  const [original, setOriginal] = useState(false);
  if (!translation) return { translated: undefined, control: null };

  const control = (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-text-label">
      <Languages className="size-3.5 flex-none" strokeWidth={1.8} aria-hidden />
      {!original && (
        <span>
          {translation.from
            ? t("translatedFrom", { language: names(translation.from) })
            : t("translated")}{" "}
          ·
        </span>
      )}
      <button
        type="button"
        onClick={() => setOriginal(!original)}
        className="min-h-8 cursor-pointer font-semibold text-text-support hover:text-ink max-md:min-h-10"
      >
        {original ? t("showTranslation") : t("showOriginal")}
      </button>
    </span>
  );
  return { translated: original ? undefined : translation, control };
}
