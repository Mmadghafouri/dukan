"use client";

import { Check, Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { localeNames, rtlLocales, routing } from "@/i18n/routing";
import { useSwitchLocale } from "@/i18n/use-switch-locale";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";

// Header language button: EN in English, the language's own name elsewhere (A v2 · Home, RTL Home)
export function LanguageMenu() {
  const t = useTranslations("Header");
  const { locale, switchTo } = useSwitchLocale();

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${t("language")}, ${localeNames[locale]}`}
        className="flex h-11 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:bg-soft data-popup-open:bg-brand-tint data-popup-open:text-brand"
      >
        <Globe className="size-4.5" strokeWidth={1.8} aria-hidden />
        {locale === "en" ? "EN" : localeNames[locale]}
      </PopoverTrigger>
      <PopoverContent className="w-75 overflow-hidden rounded-xl p-0">
        <div className="px-4 pt-3.5 pb-2.5">
          <PopoverTitle className="text-[15px] font-bold">{t("language")}</PopoverTitle>
          <p className="text-[12.5px] text-text-label">{t("languageHint")}</p>
        </div>
        {routing.locales.map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={code === locale}
            onClick={() => switchTo(code)}
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 border-t border-line-divider px-4 py-2 text-start hover:bg-page"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span
                lang={code}
                className={cn("text-[15px] font-bold", code === "en" ? "font-sans" : "font-fa")}
              >
                {localeNames[code]}
              </span>
              <span className="text-[12.5px] text-text-label">
                {t(code)} · {rtlLocales.includes(code) ? t("rtl") : t("ltr")}
              </span>
            </span>
            {code === locale && (
              <Check className="size-4.5 text-brand" strokeWidth={2.4} aria-hidden />
            )}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
