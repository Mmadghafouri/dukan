"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { chipClass } from "@/ui/chip";

/** The page numbers to show: both ends, the open page and its neighbours; null is a gap. */
export function pageNumbers(page: number, last: number) {
  const reach = page === 1 || page === last ? 2 : 1;
  const shown = Array.from({ length: last }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === last || Math.abs(n - page) <= reach,
  );
  return shown.flatMap((n, i) => {
    const skipped = n - (shown[i - 1] ?? 0) - 1;
    // Instead of a gap of one page, that page
    return skipped === 0 ? [n] : [skipped === 1 ? n - 1 : null, n];
  });
}

export function Pages({
  page,
  last,
  onPage,
}: {
  page: number;
  last: number;
  onPage: (page: number) => void;
}) {
  const t = useTranslations("ProductList");
  const locale = useLocale() as Locale;
  if (last < 2) return null;

  const step = (to: number, label: string, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      aria-label={label}
      disabled={to < 1 || to > last}
      onClick={() => onPage(to)}
      className={cn(chipClass, "disabled:pointer-events-none disabled:opacity-40")}
    >
      <Icon className="size-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
    </button>
  );

  return (
    <nav aria-label={t("pages")} className="flex flex-wrap justify-center gap-1.5">
      {step(page - 1, t("previousPage"), ChevronLeft)}
      {pageNumbers(page, last).map((n, i) =>
        n === null ? (
          <span key={`gap${i}`} className="px-1 py-2 text-text-label">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-label={t("page", { n: formatNumber(n, locale) })}
            aria-current={n === page ? "page" : undefined}
            onClick={() => onPage(n)}
            className={cn(
              chipClass,
              "tabular-nums",
              n === page && "border-brand bg-brand font-bold text-surface hover:border-brand",
            )}
          >
            {formatNumber(n, locale)}
          </button>
        ),
      )}
      {step(page + 1, t("nextPage"), ChevronRight)}
    </nav>
  );
}
