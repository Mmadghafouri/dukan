"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { Flag } from "@/components/flag";
import { localeNames, routing } from "@/i18n/routing";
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
      <PopoverContent className="w-44 overflow-hidden rounded-xl p-0">
        <PopoverTitle className="sr-only">{t("language")}</PopoverTitle>
        {routing.locales.map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={code === locale}
            onClick={() => switchTo(code)}
            className={cn(
              "flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-start not-first:border-t not-first:border-line-divider",
              code === locale ? "bg-brand-tint" : "hover:bg-page",
            )}
          >
            <Flag locale={code} />
            <span
              lang={code}
              className={cn("text-[15px] font-bold", code === "en" ? "font-sans" : "font-fa")}
            >
              {localeNames[code]}
            </span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
