"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Box,
  ChartNoAxesColumn,
  Eye,
  Inbox,
  LayoutGrid,
  LogOut,
  PanelsTopLeft,
  ReceiptText,
  Shield,
  SlidersHorizontal,
  Tag,
  Users,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import { getPathname, Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminSettings,
  useAdminDashboard,
  useAdminDiscounts,
  useAdminModeration,
  useAdminSettings,
  useAdminUsers,
  waitingRequests,
} from "@/modules/admin/use-admin";
import { Badge } from "@/ui/badge";
import { notify } from "@/ui/toaster";

// The admin panel's pages, in the order of the admin frames' side menu
export const adminLinks = [
  { href: "/admin", key: "dashboard", Icon: LayoutGrid },
  { href: "/admin/products/pending", key: "catalog", Icon: Box },
  { href: "/admin/orders", key: "orders", Icon: ReceiptText },
  { href: "/admin/users", key: "users", Icon: Users },
  { href: "/admin/requests", key: "requests", Icon: Inbox },
  { href: "/admin/finance", key: "finance", Icon: ChartNoAxesColumn },
  { href: "/admin/discounts", key: "discounts", Icon: Tag },
  { href: "/admin/moderation", key: "moderation", Icon: Shield },
  { href: "/admin/home", key: "home", Icon: PanelsTopLeft },
  { href: "/admin/settings", key: "settings", Icon: SlidersHorizontal },
] as const;
export type AdminPage = (typeof adminLinks)[number]["key"];

// The four Catalog pages, joined by one row of section links
export const catalogLinks = [
  { href: "/admin/products", key: "products" },
  { href: "/admin/products/pending", key: "pending" },
  { href: "/admin/categories", key: "categories" },
  { href: "/admin/types", key: "types" },
] as const;

/** Which menu page an admin path belongs to. */
export function pageOf(pathname: string): AdminPage | undefined {
  if (pathname === "/admin") return "dashboard";
  if (catalogLinks.some(({ href }) => pathname.startsWith(href))) return "catalog";
  return adminLinks.find(({ href }) => href !== "/admin" && pathname.startsWith(href))?.key;
}

const card = "rounded-2xl border border-line-card bg-surface";
const row =
  "relative flex min-h-10 w-full items-center gap-3 rounded-sm px-3 text-start text-sm text-text-body transition-colors duration-(--duration-fast) hover:bg-page";
const note = "text-xs font-medium text-text-label tabular-nums";

type Count = { n: number; urgent: boolean } | undefined;

/** Each page's count on the menu: red for what waits for an admin, grey for totals. */
export function useMenuCounts(): (page: AdminPage) => Count {
  const dash = useAdminDashboard().data;
  const users = useAdminUsers({ type: "all", page: 1 }).data?.counts.all;
  const codes = useAdminDiscounts().data?.counts.active;
  const reports = useAdminModeration().data?.counts.all;
  const of = (n: number | undefined, urgent: boolean): Count =>
    n === undefined ? undefined : { n, urgent };
  return (page) => {
    switch (page) {
      case "catalog":
        return of(dash?.waiting.pendingProducts.n, true);
      case "orders":
        return of(dash?.orders, false);
      case "users":
        return of(users, false);
      case "requests":
        return of(dash && waitingRequests(dash.waiting), true);
      case "discounts":
        return of(codes, false);
      case "moderation":
        return of(reports, true);
      default:
        return undefined;
    }
  };
}

function MenuCount({ count }: { count: Count }) {
  const locale = useLocale() as Locale;
  if (!count || count.n === 0) return null;
  const n = formatNumber(count.n, locale);
  return count.urgent ? <Badge>{n}</Badge> : <span className={note}>{n}</span>;
}

/** "Auto on, every 10 s", with a green dot while on. */
export function AutoLine({ settings, long }: { settings?: AdminSettings; long?: boolean }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  if (!settings) return <span className="h-4 w-28 animate-pulse rounded-sm bg-soft" />;
  const { autoProcessing, autoProcessingSeconds } = settings.settings;
  const n = formatNumber(autoProcessingSeconds, locale);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        aria-hidden
        className={cn(
          "size-2 flex-none rounded-full",
          autoProcessing ? "bg-live" : "bg-line-strong",
        )}
      />
      <span className="truncate">
        {autoProcessing
          ? t(long ? "autoOnLong" : "autoOn", { n })
          : t(long ? "autoOffLong" : "autoOff")}
      </span>
    </span>
  );
}

export function useSignOut() {
  const t = useTranslations("Account");
  const locale = useLocale() as Locale;
  return useMutation({
    mutationFn: async () => {
      const { response } = await api.POST("/api/auth/signout");
      if (!response.ok) throw new Error(`POST /api/auth/signout answered ${response.status}`);
    },
    // A full page load, so nothing of this account stays in memory for the next one
    onSuccess: () => window.location.assign(getPathname({ href: "/", locale })),
    onError: () => notify.error(t("signOutFailed")),
  });
}

// Beside every admin page on desktop (A2-Admin frames); mobile reaches the pages from the
// dashboard's Manage list (M-Admin-Dashboard).
export function AdminMenu() {
  const t = useTranslations("Admin");
  const pathname = usePathname();
  const countOf = useMenuCounts();
  const { data: settings } = useAdminSettings();
  const signOut = useSignOut();
  const active = pageOf(pathname);

  return (
    <aside className="flex w-62 flex-none flex-col gap-3 max-md:hidden md:sticky md:top-(--sticky-top) md:max-h-[calc(100dvh-var(--sticky-top)-1rem)] md:[scrollbar-width:none] md:overflow-y-auto">
      <div className={cn(card, "flex flex-col gap-3 p-4")}>
        <div className="flex items-center gap-3">
          <span className="flex size-11 flex-none items-center justify-center rounded-md bg-ink text-[15px] font-extrabold text-surface">
            SA
          </span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[14.5px]">{t("role")}</b>
            <span className="text-[12.5px] text-text-label">{t("fullAccess")}</span>
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-line-divider pt-2.5 text-[12.5px] text-text-support">
          <AutoLine settings={settings} />
          <Link href="/admin/settings" className="flex-none font-bold text-brand-text">
            {t("change")}
          </Link>
        </div>
      </div>

      <nav aria-label={t("panel")} className={cn(card, "flex flex-col gap-0.5 p-2")}>
        {adminLinks.map(({ href, key, Icon }) => {
          const on = active === key;
          return (
            <Link
              key={key}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cn(row, on && "overflow-hidden bg-soft font-bold text-ink hover:bg-soft")}
            >
              {on && <span aria-hidden className="absolute inset-y-0 start-0 w-0.75 bg-ink" />}
              <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              <span className="flex-1">{t(`pages.${key}`)}</span>
              <MenuCount count={countOf(key)} />
            </Link>
          );
        })}
      </nav>

      <div className={cn(card, "flex flex-col gap-0.5 p-2")}>
        <Link href="/" className={row}>
          <Eye className="size-4.5" strokeWidth={1.8} aria-hidden />
          <span className="flex-1">{t("viewStorefront")}</span>
        </Link>
        <button
          type="button"
          className={cn(row, "cursor-pointer")}
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          <LogOut className="size-4.5 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
          <span className="flex-1">{t("signOut")}</span>
        </button>
      </div>
    </aside>
  );
}

// Home / Admin panel / [Catalog /] the open page [/ the order] (desktop only)
export function AdminCrumbs() {
  const t = useTranslations("Admin");
  const mobile = useTranslations("Mobile");
  const pathname = usePathname();
  const page = pageOf(pathname);
  const section = catalogLinks.find(({ href }) => pathname === href);
  const order = pathname.match(/^\/admin\/orders\/(.+)$/)?.[1];
  const crumbs: { href?: string; label: string }[] = [
    { href: "/", label: mobile("home") },
    { href: "/admin", label: t("panel") },
    ...(section
      ? [
          { href: "/admin/products/pending", label: t("pages.catalog") },
          { label: t(`catalog.${section.key}`) },
        ]
      : order
        ? [
            { href: "/admin/orders", label: t("pages.orders") },
            { label: decodeURIComponent(order) },
          ]
        : page && page !== "dashboard"
          ? [{ label: t(`pages.${page}`) }]
          : [{ label: t("pages.dashboard") }]),
  ];
  return (
    <p className="text-[13px] text-text-label max-md:hidden">
      {crumbs.map((c, i) => (
        <span key={i}>
          {i > 0 && " / "}
          {c.href ? (
            <Link href={c.href}>{c.label}</Link>
          ) : (
            <b className="text-ink" dir="auto">
              {c.label}
            </b>
          )}
        </span>
      ))}
    </p>
  );
}
