"use client";

import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { formatNumber } from "@/i18n/format";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  useAdminCategories,
  useAdminDashboard,
  useAdminProducts,
  useAdminTypes,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { chipClass } from "@/ui/chip";
import { catalogLinks } from "@/widgets/admin-menu/admin-menu";

/** Desktop card: white with a thin border. */
export const card = "rounded-2xl border border-line-card bg-surface";
/** Mobile card: white, no border, rounder. */
export const mcard = "rounded-3xl bg-surface";
/** Desktop card on desktop, mobile card on mobile. */
export const panel = "rounded-2xl bg-surface md:border md:border-line-card max-md:rounded-3xl";
/** Grey table header cells. */
export const th =
  "border-b border-line-card px-4 py-3 text-start text-xs font-semibold text-text-label";

export const useN = () => {
  const locale = useLocale() as Locale;
  return (v: number) => formatNumber(v, locale);
};

/** The page's title with its line on desktop, and its short note on the end on mobile. */
export function PageHead({
  title,
  sub,
  note,
  action,
}: {
  title: string;
  sub?: React.ReactNode;
  note?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-4 max-md:items-baseline max-md:gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
          {title}
        </h1>
        {sub && <p className="mt-1.5 text-sm text-text-label max-md:hidden">{sub}</p>}
      </div>
      {note && <span className="truncate text-[12.5px] text-text-label md:hidden">{note}</span>}
      {action && <div className="flex-none">{action}</div>}
    </div>
  );
}

/** The row of section links that joins the four Catalog pages, with their counts. */
export function CatalogSections() {
  const t = useTranslations("Admin");
  const pathname = usePathname();
  const products = useAdminProducts({ status: "all", page: 1 }).data?.counts.all;
  const pending = useAdminDashboard().data?.waiting.pendingProducts.n;
  const categories = useAdminCategories().data?.length;
  const types = useAdminTypes().data?.length;
  const counts = { products, pending, categories, types };
  return (
    <nav
      aria-label={t("catalog.sections")}
      className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
    >
      {catalogLinks.map(({ href, key }) => {
        const on = pathname === href;
        const count = counts[key];
        return (
          <Link
            key={key}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn(
              chipClass,
              "h-10 px-3.5 text-sm font-semibold text-ink max-md:h-10",
              on && "border-ink bg-ink text-surface hover:border-ink",
            )}
          >
            <span className="md:hidden">{t(`catalog.short.${key}`)}</span>
            <span className="max-md:hidden">
              {t(key === "pending" ? "catalog.short.pending" : `catalog.${key}`)}
            </span>
            {count !== undefined && (
              <span
                className={cn(
                  "text-xs font-medium tabular-nums max-md:hidden",
                  on ? "text-surface/70" : "text-text-label",
                )}
              >
                <Count value={count} />
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** "Showing 1 to 20 of 312 orders", with Previous and Next. */
export function Pager({
  page,
  pageSize,
  total,
  shown,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  shown: string;
  onPage: (page: number) => void;
}) {
  const t = useTranslations("Admin");
  const last = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line-divider px-4 py-3 max-md:border-0 max-md:px-0">
      <span className="text-[13px] text-text-label tabular-nums">{shown}</span>
      <div className="flex gap-2">
        <Button size="44" variant="white" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t("previous")}
        </Button>
        <Button size="44" variant="white" disabled={page >= last} onClick={() => onPage(page + 1)}>
          {t("next")}
        </Button>
      </div>
    </div>
  );
}

/** The first and last row numbers of a page. */
export const range = (page: number, pageSize: number, total: number) => ({
  from: total ? (page - 1) * pageSize + 1 : 0,
  to: Math.min(page * pageSize, total),
});

type Pick = { id: string; label: string };

/** A search field whose results open under it; picking one fills the field with its name. */
export function SearchPick({
  id,
  label,
  value,
  typed,
  onType,
  options,
  onPick,
}: {
  id: string;
  label: string;
  value?: Pick;
  typed: string;
  onType: (text: string) => void;
  options: Pick[];
  onPick: (pick: Pick) => void;
}) {
  const t = useTranslations("Admin");
  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value && !typed ? value.label : typed}
        placeholder={t("search")}
        onChange={(e) => onType(e.target.value)}
        autoComplete="off"
      />
      {typed && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-auto rounded-md border border-line-card bg-surface p-1 shadow-[0_8px_24px_rgb(15_17_21/0.08)]">
          {options.slice(0, 8).map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="w-full cursor-pointer truncate rounded-sm px-3 py-2 text-start text-[13.5px] hover:bg-page"
                onClick={() => {
                  onPick(o);
                  onType("");
                }}
              >
                {o.label}
              </button>
            </li>
          ))}
          {options.length === 0 && (
            <li className="px-3 py-2 text-[13px] text-text-label">{t("noResults")}</li>
          )}
        </ul>
      )}
    </div>
  );
}
