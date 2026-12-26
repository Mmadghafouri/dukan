"use client";

import { ChevronDown, Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { Flag } from "@/components/flag";
import { localeNames, routing } from "@/i18n/routing";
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
        <div className="flex flex-col gap-1">
          {routing.locales.map((code) => (
            <SheetClose
              key={code}
              aria-pressed={code === locale}
              onClick={() => switchTo(code)}
              className={cn(
                "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2 text-start",
                code === locale ? "bg-brand-tint" : "bg-page",
              )}
            >
              <Flag locale={code} />
              <span
                lang={code}
                className={cn("text-[15px] font-bold", code === "en" ? "font-sans" : "font-fa")}
              >
                {localeNames[code]}
              </span>
            </SheetClose>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
