import { defineRouting } from "next-intl/routing";

// English has no prefix (/dev/ui); the others do (/fa/dev/ui). The choice is kept in the
// NEXT_LOCALE cookie, which next-intl sets by default.
export const routing = defineRouting({
  locales: ["en", "fa", "ar", "ckb"],
  defaultLocale: "en",
  localePrefix: "as-needed",
});

export type Locale = (typeof routing.locales)[number];

export const rtlLocales: readonly Locale[] = ["fa", "ar", "ckb"];

// Each language by its own name, for the language menus
export const localeNames: Record<Locale, string> = {
  en: "English",
  fa: "فارسی",
  ar: "العربية",
  ckb: "کوردی",
};
