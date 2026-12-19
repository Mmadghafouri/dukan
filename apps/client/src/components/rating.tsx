import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** The star with the average and, when given, the number of ratings. Nothing before the first one. */
export function Rating({
  value,
  count,
  className,
}: {
  value: number;
  count?: number;
  className?: string;
}) {
  const t = useTranslations("Product");
  const locale = useLocale() as Locale;
  if (!value) return null;
  const average = formatNumber(value, locale, { minimumFractionDigits: 1 });
  return (
    <span className={cn("flex items-center gap-1 text-xs text-text-label", className)}>
      <span className="sr-only">{t("rating", { value: average })}</span>
      <Star className="size-3 fill-amber text-amber" aria-hidden />
      <b aria-hidden className="text-ink tabular-nums">
        {average}
      </b>
      {count !== undefined && <bdi className="tabular-nums">({formatNumber(count, locale)})</bdi>}
    </span>
  );
}
