"use client";

import { Check, ChevronDown, Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { localeNames, rtlLocales, routing } from "@/i18n/routing";
import { useSwitchLocale } from "@/i18n/use-switch-locale";
import { cn } from "@/lib/utils";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/ui/sheet";

// The Account tab's language button and its bottom sheet (M-Account)
export function LanguageSheet() {
  const t = useTranslations("Header");
  const account = useTranslations("Account");
  const { locale, switchTo } = useSwitchLocale();

  return (
    <Sheet>
      <SheetTrigger className="flex min-h-11 cursor-pointer items-center gap-2 self-center rounded-lg bg-surface px-4 text-[13.5px] font-bold md:hidden">
        <Globe className="size-4.5" strokeWidth={1.8} aria-hidden />
        {account("languageLine", { language: t(locale) })}
        <ChevronDown className="size-4" strokeWidth={1.8} aria-hidden />
      </SheetTrigger>
      <SheetContent title={t("language")}>
        <p className="pb-3 text-[12.5px] text-text-label">{t("languageHint")}</p>
        <div className="flex flex-col gap-1.5">
          {routing.locales.map((code) => (
            <SheetClose
              key={code}
              aria-pressed={code === locale}
              onClick={() => switchTo(code)}
              className={cn(
                "flex min-h-15 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 text-start",
                code === locale ? "bg-brand-tint" : "bg-page",
              )}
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
            </SheetClose>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
