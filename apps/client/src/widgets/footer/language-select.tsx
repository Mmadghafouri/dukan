"use client";

import { localeNames, routing, type Locale } from "@/i18n/routing";
import { useSwitchLocale } from "@/i18n/use-switch-locale";
import { Select } from "@/ui/select";

const items = routing.locales.map((code) => ({ value: code, label: localeNames[code] }));

export function LanguageSelect({ label }: { label: string }) {
  const { locale, switchTo } = useSwitchLocale();
  return (
    <Select
      aria-label={label}
      items={items}
      value={locale}
      onValueChange={(value) => value && switchTo(value as Locale)}
      className="h-10 text-[13px] max-md:h-11"
    />
  );
}
