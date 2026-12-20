import { useTranslations } from "next-intl";

/** A field's unit in the page's language; one without a translation stays as the admin wrote it. */
export function useUnit() {
  const t = useTranslations("Units");
  return (unit: string) => (t.has(unit as "in") ? t(unit as "in") : unit);
}
