"use client";

import {
  ArrowLeft,
  ArrowRight,
  Box,
  ChartNoAxesColumn,
  ChevronRight,
  Inbox,
  ReceiptText,
  Tag,
  Users,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  type AdminDashboard,
  type AdminSettings,
  useAdminDashboard,
  useAdminDiscounts,
  useAdminFinance,
  useAdminSettings,
} from "@/modules/admin/use-admin";
import { Badge } from "@/ui/badge";
import { buttonVariants } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { adminLinks, AutoLine, useMenuCounts } from "@/widgets/admin-menu/admin-menu";
import { Figure, SalesChart } from "@/views/seller/dashboard-view";
import { card, mcard, useN } from "./admin-parts";

const STATUSES = ["paid", "checking", "sending", "delivered", "cancelled"] as const;
type Usage = AdminDashboard["usage"][number];

/** Revenue, waiting work and free-tier usage (A2-Admin-Dashboard, M-Admin-Dashboard). */
export function DashboardView() {
  const { data: dash } = useAdminDashboard();
  const { data: settings } = useAdminSettings();
  if (!dash) return <DashboardSkeleton />;
  return (
    <>
      <Desktop dash={dash} settings={settings} />
      <Mobile dash={dash} settings={settings} />
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-3.5" aria-busy>
      <Skeleton className="h-10 w-60" />
      <div className="grid grid-cols-4 gap-3.5 max-md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-30 rounded-2xl max-md:rounded-3xl" />
        ))}
      </div>
      <Skeleton className="h-75 rounded-2xl max-md:rounded-3xl" />
    </div>
  );
}

/** The 30 days' sales, their first and last day, and the best day. */
function useSales(dash: AdminDashboard) {
  const locale = useLocale() as Locale;
  const { days } = dash;
  const best = days.reduce((b, d) => (d.salesCents > b.salesCents ? d : b), days[0]!);
  const short = (d: string) => formatDate(d, locale, { day: "numeric", month: "short" });
  return { best, short, from: short(days[0]!.date), to: short(days.at(-1)!.date) };
}

/** What waits for an admin, as the Needs you list shows it. */
function useNeeds(dash: AdminDashboard) {
  const t = useTranslations("Admin");
  const n = useN();
  const locale = useLocale() as Locale;
  const w = dash.waiting;
  const money = (c?: number) => formatPrice(c ?? 0, locale);
  return [
    {
      key: "pending",
      href: "/admin/products/pending",
      Icon: Box,
      n: w.pendingProducts.n,
      note: w.pendingProducts.duplicates
        ? t("needs.duplicates", { n: n(w.pendingProducts.duplicates) })
        : t("needs.noDuplicates"),
    },
    {
      key: "sellerRequests",
      href: "/admin/requests",
      Icon: Inbox,
      n: w.sellerRequests.n,
      note: t("needs.sellerNote"),
    },
    {
      key: "adminRequests",
      href: "/admin/requests",
      Icon: Inbox,
      n: w.adminRequests.n,
      note: t("needs.adminNote"),
    },
    {
      key: "categoryRequests",
      href: "/admin/requests",
      Icon: Inbox,
      n: w.categoryRequests.n,
      note: t("needs.categoryNote"),
    },
    {
      key: "returns",
      href: "/admin/requests",
      Icon: ReceiptText,
      n: w.returns.n,
      note: t("needs.refunds", { amount: money(w.returns.cents) }),
    },
    {
      key: "withdrawals",
      href: "/admin/requests",
      Icon: Wallet,
      n: w.withdrawals.n,
      note: t("needs.payouts", { amount: money(w.withdrawals.cents) }),
    },
  ].filter((x) => x.n > 0);
}

function Desktop({ dash, settings }: { dash: AdminDashboard; settings?: AdminSettings }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const { from, to } = useSales(dash);
  const percent = settings?.settings.commissionPercent;
  const p = dash.packages;

  return (
    <div className="flex flex-col gap-5 max-md:hidden">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{t("pages.dashboard")}</h1>
          <p className="mt-1.5 text-sm text-text-label">
            {formatDate(new Date(), locale, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {t("last30AllSellers")}
          </p>
        </div>
        <Link
          href="/admin/settings"
          className={buttonVariants({ variant: "white", size: "44", className: "text-[13.5px]" })}
        >
          <AutoLine settings={settings} long />
        </Link>
      </div>

      <div className="grid grid-cols-4 gap-3.5 max-lg:grid-cols-2">
        <Figure
          Icon={ChartNoAxesColumn}
          label={t("salesAll")}
          value={<Price cents={dash.last30.salesCents} />}
          sub={t("beforeCommission", { from, to })}
        />
        <Figure
          dark
          Icon={Tag}
          label={t("commissionEarned")}
          value={<Price cents={dash.last30.commissionCents} />}
          sub={percent === undefined ? "" : t("ofEverySale", { n: n(percent) })}
        />
        <Figure
          Icon={ReceiptText}
          label={t("pages.orders")}
          value={n(dash.orders)}
          sub={t("sendingChecking", { sending: n(p.sending), checking: n(p.checking) })}
          action={
            <Link href="/admin/orders" className="font-bold text-brand-text">
              {t("open")}
            </Link>
          }
        />
        <Figure
          Icon={Users}
          label={t("newUsers")}
          value={n(dash.last30.newUsers)}
          sub={t("becameSellers", {
            n: n(dash.last30.newSellers),
            waiting: n(dash.waiting.sellerRequests.n),
          })}
          action={
            <Link href="/admin/requests" className="font-bold text-brand-text">
              {t("review")}
            </Link>
          }
        />
      </div>

      <SalesChart days={dash.days} />

      <div className="flex flex-wrap items-stretch gap-5">
        <PackagesByStatus dash={dash} className="min-w-0 flex-[999_1_480px]" />
        <NeedsYou dash={dash} className="min-w-0 flex-[1_1_300px]" />
      </div>

      <UsageCard usage={dash.usage} />
    </div>
  );
}

function PackagesByStatus({ dash, className }: { dash: AdminDashboard; className?: string }) {
  const t = useTranslations("Admin");
  const orders = useTranslations("Orders");
  const n = useN();
  const all = Object.values(dash.packages).reduce((a, b) => a + b, 0);
  const top = Math.max(1, ...STATUSES.map((s) => dash.packages[s]));
  return (
    <section className={cn(card, "flex flex-col gap-4 p-5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{t("byStatus")}</h2>
        <span className="text-[12.5px] text-text-label tabular-nums">
          {t("ordersPackages", { orders: n(dash.orders), packages: n(all) })}
        </span>
      </div>
      <div className="flex flex-col gap-3">
        {STATUSES.map((s) => (
          <div key={s} className="flex items-center gap-3">
            <StatusPill status={s} className="w-24 justify-center">
              {orders(`status.${s}`)}
            </StatusPill>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
              <span
                className="block h-full rounded-full bg-ink transition-[width] duration-(--duration-base) ease-out"
                style={{ width: `${(dash.packages[s] / top) * 100}%` }}
              />
            </span>
            <b className="w-14 text-end text-[13.5px] tabular-nums">
              <Count value={dash.packages[s]} />
            </b>
          </div>
        ))}
      </div>
      <p className="mt-auto text-[12.5px] text-text-label">{t("stepsNote")}</p>
    </section>
  );
}

function NeedsYou({ dash, className }: { dash: AdminDashboard; className?: string }) {
  const t = useTranslations("Admin");
  const needs = useNeeds(dash);
  const total = needs.reduce((a, x) => a + x.n, 0);
  return (
    <section className={cn(card, "flex flex-col gap-1 p-5", className)}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-bold">{t("needsYou")}</h2>
        {total > 0 && (
          <Badge>
            <Count value={total} />
          </Badge>
        )}
      </div>
      {needs.length === 0 ? (
        <p className="border-t border-line-divider pt-3 text-[13.5px] text-text-label">
          {t("nothingWaits")}
        </p>
      ) : (
        needs.map((x) => (
          <Link
            key={x.key}
            href={x.href}
            className="flex items-center gap-3 border-t border-line-divider py-2.5 hover:text-brand"
          >
            <span className="min-w-0 flex-1 text-[13.5px] leading-[1.35]">
              <span className="block font-semibold text-ink">{t(`needs.${x.key}`)}</span>
              <span className="text-xs text-text-label">{x.note}</span>
            </span>
            <b className="tabular-nums">
              <Count value={x.n} />
            </b>
            <ArrowRight
              className="size-4 text-text-label rtl:-scale-x-100"
              strokeWidth={1.8}
              aria-hidden
            />
          </Link>
        ))
      )}
    </section>
  );
}

/** "124k of 200k", "364 MB of 512 MB": counts in thousands, bytes in MB or GB. */
function useUsed() {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const compact = (v: number) =>
    formatNumber(v, locale, { notation: "compact", maximumFractionDigits: 1 });
  return (u: Usage) => {
    if (u.key !== "blob" && u.key !== "mongodb") {
      return t("usedOf", { used: compact(u.used), limit: compact(u.limit) });
    }
    const gb = u.limit >= 1024 ** 3;
    const unit = gb ? 1024 ** 3 : 1024 ** 2;
    const size = (v: number) =>
      formatNumber(v / unit, locale, { maximumFractionDigits: gb ? 2 : 0 });
    return t(gb ? "usedOfGb" : "usedOfMb", { used: size(u.used), limit: size(u.limit) });
  };
}

const barTone = (pct: number) => (pct >= 90 ? "bg-brand" : pct >= 70 ? "bg-amber" : "bg-ink");

function UsageCard({ usage }: { usage: Usage[] }) {
  const t = useTranslations("Admin");
  const n = useN();
  const used = useUsed();
  return (
    <section className={cn(card, "flex flex-col gap-4 p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{t("usage")}</h2>
          <span className="text-[12.5px] text-text-label">{t("usageLine")}</span>
        </div>
        <span className="flex gap-4 text-[12.5px] text-text-support">
          {(
            [
              ["bg-ink", "fine"],
              ["bg-amber", "over70"],
              ["bg-brand", "over90"],
            ] as const
          ).map(([dot, key]) => (
            <span key={key} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2 rounded-full", dot)} />
              {t(`legend.${key}`)}
            </span>
          ))}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-2">
        {usage.map((u) => (
          <div key={u.key} className="flex flex-col gap-2.5 rounded-xl border border-line-card p-4">
            <b className="text-[13.5px]">{t(`services.${u.key}`)}</b>
            <span
              role="meter"
              aria-label={t(`services.${u.key}`)}
              aria-valuenow={u.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 overflow-hidden rounded-full bg-soft"
            >
              <span
                className={cn("block h-full rounded-full", barTone(u.percent))}
                style={{ width: `${Math.min(100, u.percent)}%` }}
              />
            </span>
            <span className="flex justify-between gap-2 text-[12.5px] text-text-label tabular-nums">
              {used(u)}
              <b className="text-ink">{t("percent", { n: n(u.percent) })}</b>
            </span>
          </div>
        ))}
        <p className="rounded-xl border border-dashed border-line-control p-4 text-[12.5px] leading-normal text-text-label">
          {t("usageNote")}
        </p>
      </div>
    </section>
  );
}

function Mobile({ dash, settings }: { dash: AdminDashboard; settings?: AdminSettings }) {
  const t = useTranslations("Admin");
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const n = useN();
  const used = useUsed();
  const { best, short, from, to } = useSales(dash);
  const needs = useNeeds(dash);
  const top = Math.max(best.salesCents, 1);
  const percent = settings?.settings.commissionPercent;
  const all = Object.values(dash.packages).reduce((a, b) => a + b, 0);
  const w = dash.waiting;
  const countOf = useMenuCounts();
  const discountCost = useAdminFinance({ type: "all", page: 1 }).data?.figures.discountCostCents;
  const uses = useAdminDiscounts().data?.codes.reduce((s, c) => s + c.usedCount, 0);

  return (
    <div className="flex flex-col gap-3 md:hidden">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-[22px] leading-7 font-extrabold tracking-tight">{t("panel")}</h1>
        <span className="text-[12.5px] text-text-label">{t("role")}</span>
      </div>

      <Link
        href="/admin/settings"
        className="flex min-h-12 items-center justify-between gap-3 rounded-[16px] bg-navy-tint px-4 text-[13.5px] text-navy-text"
      >
        <AutoLine settings={settings} long />
        <b className="flex-none">{t("change")}</b>
      </Link>

      <section className="flex flex-col gap-3 rounded-3xl bg-ink p-4.5 text-surface">
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-[12.5px] text-surface/75">{t("salesAll")}</span>
            <Price
              cents={dash.last30.salesCents}
              className="text-[28px] font-extrabold tracking-[-0.02em]"
            />
            <span className="block text-xs text-surface/75">
              {t("beforeCommission", { from, to })}
            </span>
          </span>
          {percent !== undefined && (
            <span className="flex-none rounded-full bg-surface/12 px-2.5 py-1 text-[11.5px] font-bold whitespace-nowrap tabular-nums">
              {t("commissionPill", {
                n: n(percent),
                amount: formatPrice(dash.last30.commissionCents, locale),
              })}
            </span>
          )}
        </div>
        <div
          role="img"
          aria-label={t("chartLabel", {
            day: short(best.date),
            amount: formatPrice(best.salesCents, locale),
          })}
          className="flex h-16 items-end gap-0.75"
          dir="ltr"
        >
          {dash.days.map((d, i) => (
            <span
              key={d.date}
              className={cn(
                "flex-1 rounded-[3px]",
                i === dash.days.length - 1
                  ? "bg-brand"
                  : d === best && best.salesCents > 0
                    ? "bg-surface"
                    : "bg-surface/28",
              )}
              style={{ height: `${Math.max(3, (d.salesCents / top) * 64)}px` }}
            />
          ))}
        </div>
        <div className="flex justify-between gap-2 text-[11.5px] text-surface/75">
          <span>{from}</span>
          {best.salesCents > 0 && (
            <span>
              {t("bestDay", {
                day: short(best.date),
                amount: formatPrice(best.salesCents, locale),
              })}
            </span>
          )}
          <span>{to}</span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        {[
          {
            href: "/admin/orders",
            label: t("pages.orders"),
            value: n(dash.orders),
            sub: t("sendingChecking", {
              sending: n(dash.packages.sending),
              checking: n(dash.packages.checking),
            }),
          },
          {
            href: "/admin/requests",
            label: t("newUsers"),
            value: n(dash.last30.newUsers),
            sub: t("becameSellersShort", { n: n(dash.last30.newSellers) }),
          },
          {
            href: "/admin/requests",
            label: t("waitingPayouts"),
            value: <Price cents={w.withdrawals.cents ?? 0} />,
            sub: t("withdrawalsCount", { count: w.withdrawals.n, n: n(w.withdrawals.n) }),
          },
          {
            href: "/admin/finance",
            label: t("finance.discountCost"),
            value: <Price cents={discountCost ?? 0} />,
            sub: uses === undefined ? "" : t("finance.usesShort", { count: uses, n: n(uses) }),
          },
        ].map((f) => (
          <Link key={f.label} href={f.href} className={cn(mcard, "flex flex-col gap-0.5 p-3.5")}>
            <span className="text-[12.5px] text-text-label">{f.label}</span>
            <b className="text-xl tracking-[-0.01em] tabular-nums">{f.value}</b>
            <span className="text-xs text-text-label">{f.sub}</span>
          </Link>
        ))}
      </div>

      <h2 className="mt-2 text-base font-extrabold">{t("needsYou")}</h2>
      <section className={cn(mcard, "flex flex-col px-4 py-1")}>
        {needs.length === 0 ? (
          <p className="py-4 text-[13.5px] text-text-label">{t("nothingWaits")}</p>
        ) : (
          needs.map(({ key, href, Icon, n: count, note }, i) => (
            <Link
              key={key}
              href={href}
              className={cn(
                "flex min-h-15 items-center gap-3",
                i > 0 && "border-t border-line-divider",
              )}
            >
              <span className="flex size-10 flex-none items-center justify-center rounded-md bg-brand-tint text-brand-deep">
                <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-[13px] leading-4.5">
                <b className="block text-[14.5px]">
                  {t(`needs.${key}`)} · {n(count)}
                </b>
                <span className="text-text-label">{note}</span>
              </span>
              <ChevronRight
                className="size-4 text-line-strong rtl:-scale-x-100"
                strokeWidth={1.8}
                aria-hidden
              />
            </Link>
          ))
        )}
      </section>

      <section className={cn(mcard, "flex flex-col gap-3 p-4")}>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-extrabold">{t("byStatus")}</h2>
          <span className="text-[12.5px] text-text-label tabular-nums">
            {t("packagesTotal", { n: n(all) })}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {STATUSES.map((s) => (
            <span
              key={s}
              className="flex items-center justify-between rounded-[14px] bg-page px-3 py-2.5"
            >
              <StatusPill status={s}>{orders(`status.${s}`)}</StatusPill>
              <b className="tabular-nums">
                <Count value={dash.packages[s]} />
              </b>
            </span>
          ))}
        </div>
      </section>

      <section className={cn(mcard, "flex flex-col gap-3 p-4")}>
        <div>
          <h2 className="text-base font-extrabold">{t("usage")}</h2>
          <span className="text-[12.5px] text-text-label">{t("usageNote")}</span>
        </div>
        {dash.usage.map((u) => (
          <div key={u.key} className="flex flex-col gap-1.5">
            <span className="flex justify-between text-[13.5px]">
              <b>{t(`services.${u.key}`)}</b>
              <span className="tabular-nums">{t("percent", { n: n(u.percent) })}</span>
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-soft">
              <span
                className={cn("block h-full rounded-full", barTone(u.percent))}
                style={{ width: `${Math.min(100, u.percent)}%` }}
              />
            </span>
            <span className="text-xs text-text-label tabular-nums">{used(u)}</span>
          </div>
        ))}
      </section>

      <h2 className="mt-2 text-base font-extrabold">{t("manage")}</h2>
      <nav aria-label={t("panel")} className={cn(mcard, "flex flex-col px-4 py-1")}>
        {adminLinks
          .filter((l) => l.key !== "dashboard")
          .map(({ href, key, Icon }, i) => {
            const count = countOf(key);
            return (
              <Link
                key={key}
                href={href}
                className={cn(
                  "flex min-h-13 items-center gap-3",
                  i > 0 && "border-t border-line-divider",
                )}
              >
                <span className="flex size-10 flex-none items-center justify-center rounded-md bg-page">
                  <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
                </span>
                <b className="flex-1 text-[14.5px]">{t(`pages.${key}`)}</b>
                {!!count?.n && (
                  <span className="text-[12.5px] text-text-label tabular-nums">
                    <Count value={count.n} />
                  </span>
                )}
                <ChevronRight
                  className="size-4 text-line-strong rtl:-scale-x-100"
                  strokeWidth={1.8}
                  aria-hidden
                />
              </Link>
            );
          })}
      </nav>

      <Link
        href="/account"
        className={buttonVariants({ variant: "white", size: "52", className: "text-[14.5px]" })}
      >
        <ArrowLeft className="size-4.5 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
        {t("backToAccount")}
      </Link>
    </div>
  );
}
