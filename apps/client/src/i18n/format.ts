import type { Locale } from "./routing";

// Native digits: Persian digits in Persian, Arabic-Indic in Arabic and Kurdish (PRD, Languages)
const numberingSystem: Record<Locale, string> = {
  en: "latn",
  fa: "arabext",
  ar: "arab",
  ckb: "arab",
};

// shortcut: Chrome ships no Kurdish (ckb) locale data and falls back to US English, so the server
// and browser would format differently and break hydration. Kurdish borrows Arabic number data
// (same script and digits); upgrade to "ckb" once browsers include it.
const formatLocale: Record<Locale, string> = { en: "en", fa: "fa", ar: "ar", ckb: "ar" };

// Money is stored in integer cents; every price is in US dollars. Whole dollars show no cents ($899).
export function formatPrice(cents: number, locale: Locale) {
  return new Intl.NumberFormat(formatLocale[locale], {
    style: "currency",
    currency: "USD",
    trailingZeroDisplay: "stripIfInteger",
    numberingSystem: numberingSystem[locale],
  })
    .format(cents / 100)
    .replace("US$", () => "$"); // Arabic locale data writes US$
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(formatLocale[locale], {
    ...options,
    numberingSystem: numberingSystem[locale],
  }).format(value);
}

/** "2 hr. ago", "yesterday", "12 days ago", in the page's language and digits. */
export function formatAgo(date: string, locale: Locale, now = Date.now()) {
  // The digits go in the locale tag: the options' typings have no numberingSystem
  const format = new Intl.RelativeTimeFormat(
    `${formatLocale[locale]}-u-nu-${numberingSystem[locale]}`,
    { numeric: "auto", style: "short" },
  );
  const minutes = Math.max(0, Math.floor((now - Date.parse(date)) / 60000));
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 24 * 60) return format.format(-Math.floor(minutes / 60), "hour");
  return format.format(-Math.floor(minutes / (24 * 60)), "day");
}

// Each locale's own calendar (Persian uses the Solar Hijri calendar); UTC so server and browser
// agree. Kurdish dates are all numbers, so no Arabic month names appear.
export function formatDate(
  date: Date | string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  const kurdish: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
  return new Intl.DateTimeFormat(formatLocale[locale], {
    timeZone: "UTC",
    numberingSystem: numberingSystem[locale],
    ...(locale === "ckb" ? kurdish : options),
  }).format(new Date(date));
}

/** "March 2023". Persian locale data puts the year first in its own calendar; speech does not. */
export function formatMonth(date: string, locale: Locale) {
  const text = formatDate(date, locale, { month: "long", year: "numeric" });
  return locale === "fa" ? text.replace(/^([۰-۹]+)\s+(.+)$/, "$2 $1") : text;
}

/** Turns typed Persian (۰–۹) and Arabic-Indic (٠–٩) digits into 0–9. */
export function latinDigits(text: string) {
  return text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** The number in a typed price or size ("$1,200", "۶٫۵"), or undefined when there is none. */
export function parseNumber(text: string) {
  const value = parseFloat(
    latinDigits(text)
      .replace("٫", ".")
      .replace(/[^\d.]/g, ""),
  );
  return Number.isNaN(value) ? undefined : value;
}
