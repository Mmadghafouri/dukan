"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  CircleDollarSign,
  Package,
  PackageX,
  Pencil,
  Percent,
  Plus,
  TrendingUp,
  Box,
  MessageCircleQuestion,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LineImage } from "@/modules/cart/line-parts";
import {
  type SellerOffer,
  type SellerStore,
  useSellerDashboard,
  useSellerOffers,
  useSellerPackages,
  useSellerProducts,
  useSellerQuestions,
  useSellerStore,
} from "@/modules/seller/use-seller";
import { Badge } from "@/ui/badge";
import { buttonVariants } from "@/ui/button";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { RatingLine, sellerLinks, StoreLogo } from "@/widgets/seller-menu/seller-menu";

type Dashboard = NonNullable<ReturnType<typeof useSellerDashboard>["data"]>;

const card = "rounded-2xl border border-line-card bg-surface";
const mcard = "rounded-3xl bg-surface";
const LOW = 3;

/** The platform's commission rate (the admin's setting). */
function useCommissionPercent() {
  return useQuery({
    queryKey: ["settings", "commission"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/settings/public");
      if (!data) throw new Error(JSON.stringify(error));
      return data.commissionPercent;
    },
  }).data;
}

/** Offers that are out of stock or nearly, emptiest first. */
const lowStock = (offers: SellerOffer[]) =>
  offers.filter((o) => o.state !== "paused" && o.stock <= LOW).sort((a, b) => a.stock - b.stock);

/** Store, sales, money and what needs doing (A v2 · Seller dashboard, M-Sell-Dashboard). */
export function DashboardView() {
  const { data: store } = useSellerStore();
  const { data: dash } = useSellerDashboard();
  if (!store || !dash) return <DashboardSkeleton />;
  return (
    <>
      <Desktop store={store} dash={dash} />
      <Mobile store={store} dash={dash} />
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

/** "1 to 14 Dec" for this month (UTC, as the server counts it), in the page's language. */
function useMonth() {
  const locale = useLocale() as Locale;
  const now = new Date();
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const short = (d: Date) => formatDate(d, locale, { day: "numeric", month: "short" });
  return {
    from: short(first),
    to: short(now),
  };
}

/** The 30 days: their total and best day. */
function totals(days: Dashboard["days"]) {
  const total = days.reduce((n, d) => n + d.salesCents, 0);
  const best = days.reduce((b, d) => (d.salesCents > b.salesCents ? d : b), days[0]!);
  return { total, best };
}

function Desktop({ store, dash }: { store: SellerStore; dash: Dashboard }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const month = useMonth();
  const percent = useCommissionPercent();
  const n = (v: number) => formatNumber(v, locale);
  const handle = dash.toHandle.paid + dash.toHandle.checking;

  return (
    <div className="flex flex-col gap-5 max-md:hidden">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{t("pages.dashboard")}</h1>
          <p className="mt-1.5 text-sm text-text-label">
            {formatDate(new Date(), locale, { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {store.name}
          </p>
        </div>
        <Link href="/seller/offers?add=1" className={buttonVariants()}>
          <Plus className="size-4.5" strokeWidth={2} aria-hidden />
          {t("addOffer")}
        </Link>
      </div>

      <div className="grid grid-cols-4 gap-3.5 max-lg:grid-cols-2">
        <Figure
          Icon={TrendingUp}
          label={t("salesIn")}
          value={<Price cents={dash.month.salesCents} />}
          sub={t("monthSoFar", { from: month.from, to: month.to })}
        />
        <Figure
          Icon={Package}
          label={t("toHandle")}
          value={t("packagesCount", { count: handle, n: n(handle) })}
          sub={t("paidChecking", {
            paid: n(dash.toHandle.paid),
            checking: n(dash.toHandle.checking),
          })}
          action={
            handle > 0 && (
              <Link href="/seller/packages" className="font-bold text-brand-text">
                {t("handle")}
              </Link>
            )
          }
        />
        <Figure
          dark
          Icon={CircleDollarSign}
          label={t("availableToWithdraw")}
          value={<Price cents={dash.wallet.availableCents} />}
          sub={t("pendingAmount", { amount: formatPrice(dash.wallet.pendingCents, locale) })}
          action={
            <Link
              href="/seller/wallet"
              className="rounded-sm bg-brand px-2.5 py-1.25 font-bold text-surface hover:bg-brand-deep"
            >
              {t("withdraw")}
            </Link>
          }
        />
        <Figure
          Icon={Percent}
          label={t("commissionIn")}
          value={<Price cents={dash.month.commissionCents} />}
          sub={percent === undefined ? "" : t("ofEachSale", { n: n(percent) })}
        />
      </div>

      <SalesChart days={dash.days} />

      <div className="flex flex-wrap items-start gap-5">
        <PackagesToHandle />
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-5">
          <LowStock />
          <NewQuestions />
        </div>
      </div>
    </div>
  );
}

export function Figure({
  Icon,
  label,
  value,
  sub,
  action,
  dark,
}: {
  Icon: typeof Package;
  label: string;
  value: React.ReactNode;
  sub: string;
  action?: React.ReactNode;
  dark?: boolean;
}) {
  const muted = dark ? "text-surface/75" : "text-text-label";
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-2.5 rounded-2xl p-4.5",
        dark ? "bg-ink text-surface" : card,
      )}
    >
      <span className={cn("flex items-center gap-2 text-[13px]", muted)}>
        <Icon className="size-4" strokeWidth={1.8} aria-hidden />
        {label}
      </span>
      <b className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] tabular-nums">
        {value}
      </b>
      <span className={cn("flex items-center justify-between gap-2 text-[12.5px]", muted)}>
        {sub}
        {action}
      </span>
    </section>
  );
}

// Round steps for the chart's lines: $500, $1,000, $2,500 ...
function niceMax(cents: number) {
  const steps = [1, 2, 2.5, 5, 10];
  const power = 10 ** Math.floor(Math.log10(Math.max(cents, 100)));
  const step = steps.find((s) => s * power * 4 >= cents)! * power;
  return step * 4;
}

/** The 30 days as a bar chart or a table; also on the admin dashboard. */
export function SalesChart({ days }: { days: Dashboard["days"] }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const [view, setView] = useState("chart");
  const [hover, setHover] = useState<number | null>(null);
  const { total, best } = totals(days);
  const max = niceMax(best.salesCents);
  const short = (d: string) => formatDate(d, locale, { day: "numeric", month: "short" });
  const money = (c: number) => formatPrice(c, locale);

  return (
    <section className={cn(card, "flex flex-col gap-4 p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{t("last30")}</h2>
          <span className="text-[12.5px] text-text-label">
            {t("last30Line", {
              total: money(total),
              from: short(days[0]!.date),
              to: short(days.at(-1)!.date),
            })}
            {best.salesCents > 0 &&
              ` · ${t("bestDay", { day: short(best.date), amount: money(best.salesCents) })}`}
          </span>
        </div>
        <Segmented
          aria-label={t("viewAs")}
          value={view}
          onValueChange={setView}
          className="h-9 w-44"
          options={[
            { value: "chart", label: t("chart") },
            { value: "table", label: t("table") },
          ]}
        />
      </div>

      {view === "chart" ? (
        <div className="relative h-58" dir="ltr">
          {[4, 3, 2, 1, 0].map((i) => (
            <span
              key={i}
              aria-hidden
              className="absolute inset-x-0 flex items-center gap-2"
              style={{ top: `${((4 - i) / 4) * 200}px` }}
            >
              <span className="w-11 -translate-y-1/2 text-end text-[11px] text-text-label tabular-nums">
                {formatPrice(Math.round((max * i) / 4 / 100) * 100, locale)}
              </span>
              <span className="h-px flex-1 bg-line-divider" />
            </span>
          ))}
          <div className="absolute start-13 end-0 top-0 flex h-50 items-end gap-1">
            {days.map((d, i) => (
              <button
                key={d.date}
                type="button"
                aria-label={`${short(d.date)}: ${money(d.salesCents)}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onBlur={() => setHover(null)}
                className="group relative flex h-full flex-1 cursor-default items-end"
              >
                <span
                  className={cn(
                    "w-full rounded-t-[4px] transition-[height,background-color] duration-(--duration-base) ease-out",
                    i === days.length - 1 ? "bg-brand" : hover === i ? "bg-ink" : "bg-line-strong",
                  )}
                  style={{ height: `${Math.max(2, (d.salesCents / max) * 100)}%` }}
                />
                {hover === i && (
                  <span className="absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 rounded-md border border-line-card bg-surface px-2.5 py-1.5 whitespace-nowrap shadow-md">
                    <b className="block text-[13px] tabular-nums">
                      <Price cents={d.salesCents} />
                    </b>
                    <span className="text-[11.5px] text-text-label">{short(d.date)}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
          <div aria-hidden className="absolute start-13 end-0 top-52.5 flex gap-1">
            {days.map((d, i) => (
              <span key={d.date} className="flex-1 text-center text-[11px] text-text-label">
                {i % 5 === 0 || i === days.length - 1 ? short(d.date) : ""}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-h-58 overflow-y-auto rounded-xl border border-line-card">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="sticky top-0 bg-page text-xs text-text-label">
                <th
                  scope="col"
                  className="w-1/2 border-b border-line-card px-4 py-3 text-start font-semibold"
                >
                  {t("day")}
                </th>
                <th
                  scope="col"
                  className="w-1/2 border-b border-line-card px-4 py-3 text-end font-semibold"
                >
                  {t("sales")}
                </th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date} className="border-b border-line-divider last:border-0">
                  <td className="px-4 py-2.5">{formatDate(d.date, locale)}</td>
                  <td className="px-4 py-2.5 text-end">
                    <Price cents={d.salesCents} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PackagesToHandle() {
  const t = useTranslations("Seller");
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const { data } = useSellerPackages("to_handle");
  const rows = data?.packages.slice(0, 5);
  return (
    <section className={cn(card, "min-w-0 flex-[999_1_480px] overflow-hidden")}>
      <div className="flex items-center justify-between px-5 py-4.5">
        <h2 className="text-lg font-bold">{t("packagesToHandle")}</h2>
        <Link href="/seller/packages" className="text-[13.5px] font-bold text-brand-text">
          {t("allPackages")}
        </Link>
      </div>
      {!rows ? (
        <Skeleton className="mx-5 mb-5 h-40" />
      ) : rows.length === 0 ? (
        <p className="border-t border-line-divider px-5 py-8 text-center text-[13.5px] text-text-label">
          {t("nothingToHandle")}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-125 text-[13.5px]">
            <thead>
              <tr className="bg-page text-xs text-text-label">
                {(
                  [
                    ["package", "w-[24%]"],
                    ["items", "w-[40%]"],
                    ["total", "w-[16%] text-end"],
                    ["status", "w-[20%]"],
                  ] as const
                ).map(([col, cls]) => (
                  <th
                    key={col}
                    scope="col"
                    className={cn(
                      "border-y border-line-card px-4 py-3 text-start font-semibold",
                      cls,
                    )}
                  >
                    {t(`cols.${col}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const first = p.items[0]!;
                const label = [first.title, ...first.options.slice(0, 1).map((o) => o.value)].join(
                  ", ",
                );
                return (
                  <tr key={p.id} className="border-b border-line-divider last:border-0">
                    <th scope="row" className="px-4 py-3.5 text-start">
                      <Link
                        href="/seller/packages"
                        dir="ltr"
                        className="block font-bold hover:text-brand"
                      >
                        {p.label}
                      </Link>
                      <span className="block text-xs font-medium text-text-label">
                        {[p.buyer, p.city].filter(Boolean).join(t("comma"))}
                      </span>
                    </th>
                    <td className="px-4 py-3.5">
                      <span className="flex items-center gap-2.5">
                        <LineImage line={first} className="size-10 rounded-[10px]" />
                        <span className="leading-[1.35]">
                          {label} × {formatNumber(first.quantity, locale)}
                          {p.items.length > 1 &&
                            ` ${t("andMore", { n: formatNumber(p.items.length - 1, locale) })}`}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <Price cents={p.itemsTotalCents} className="font-bold" />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill status={p.status === "paid" ? "paid" : "checking"}>
                        {orders(`status.${p.status === "paid" ? "paid" : "checking"}`)}
                      </StatusPill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StockNote({ offer }: { offer: SellerOffer }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  return offer.stock === 0 ? (
    <span className="block text-xs font-bold text-error-text">{t("outOfStock")}</span>
  ) : (
    <span className="block text-xs font-bold text-amber-text">
      {t("left", { n: formatNumber(offer.stock, locale) })}
    </span>
  );
}

const offerName = (o: SellerOffer) => [o.product.title, o.variant.name].filter(Boolean).join(", ");

function LowStock() {
  const t = useTranslations("Seller");
  const { data: offers } = useSellerOffers();
  const low = offers && lowStock(offers).slice(0, 3);
  return (
    <section className={cn(card, "flex flex-col gap-3 px-5 py-4.5")}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{t("lowStock")}</h2>
        <Link href="/seller/offers" className="text-[13px] font-bold text-brand-text">
          {t("pages.offers")}
        </Link>
      </div>
      {!low ? (
        <Skeleton className="h-24" />
      ) : low.length === 0 ? (
        <p className="border-t border-line-divider pt-3 text-[13.5px] text-text-label">
          {t("stockFine")}
        </p>
      ) : (
        low.map((o) => (
          <div key={o.id} className="flex items-center gap-3 border-t border-line-divider pt-3">
            <LineImage line={o.product} className="size-9 rounded-[10px]" />
            <span className="min-w-0 flex-1 text-[13.5px] leading-[1.35]">
              {offerName(o)}
              <StockNote offer={o} />
            </span>
          </div>
        ))
      )}
    </section>
  );
}

function NewQuestions() {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const { data } = useSellerQuestions("waiting");
  return (
    <section className={cn(card, "flex flex-col gap-3 px-5 py-4.5")}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{t("newQuestions")}</h2>
        {!!data?.counts.waiting && (
          <Badge>
            <Count value={data.counts.waiting} />
          </Badge>
        )}
      </div>
      {!data ? (
        <Skeleton className="h-24" />
      ) : data.questions.length === 0 ? (
        <p className="border-t border-line-divider pt-3 text-[13.5px] text-text-label">
          {t("allAnswered")}
        </p>
      ) : (
        <>
          {data.questions.slice(0, 2).map((q) => (
            <p
              key={q.id}
              className="border-t border-line-divider pt-3 text-[13.5px] leading-[1.45]"
            >
              <bdi dir="auto">{t("quoted", { text: q.text })}</bdi>
              <span className="mt-0.5 block text-xs text-text-label">
                {q.author} · {formatDate(q.createdAt, locale, { day: "numeric", month: "short" })}
              </span>
            </p>
          ))}
          <Link
            href="/seller/questions"
            className={buttonVariants({ variant: "white", size: "44", className: "self-start" })}
          >
            {t("answerQuestions")}
          </Link>
        </>
      )}
    </section>
  );
}

function Mobile({ store, dash }: { store: SellerStore; dash: Dashboard }) {
  const t = useTranslations("Seller");
  const account = useTranslations("Account");
  const locale = useLocale() as Locale;
  const month = useMonth();
  const percent = useCommissionPercent();
  const { data: offers } = useSellerOffers();
  const { data: products } = useSellerProducts();
  const n = (v: number) => formatNumber(v, locale);
  const { total, best } = totals(dash.days);
  const top = Math.max(best.salesCents, 1);
  const short = (d: string) => formatDate(d, locale, { day: "numeric", month: "short" });
  const handle = dash.toHandle.paid + dash.toHandle.checking;
  const low = offers ? lowStock(offers) : [];
  const pending = products?.filter((p) => p.status === "pending") ?? [];
  const waiting = store.menu.waitingQuestions;

  const todo = [
    handle > 0 && {
      href: "/seller/packages",
      Icon: Package,
      urgent: true,
      title:
        dash.toHandle.paid > 0
          ? t("todo.startChecking", { count: dash.toHandle.paid, n: n(dash.toHandle.paid) })
          : t("todo.beingChecked", { count: dash.toHandle.checking, n: n(dash.toHandle.checking) }),
      sub:
        dash.toHandle.paid > 0 && dash.toHandle.checking > 0
          ? t("todo.andChecked", { n: n(dash.toHandle.checking) })
          : t("todo.markSent"),
    },
    waiting > 0 && {
      href: "/seller/questions",
      Icon: MessageCircleQuestion,
      urgent: true,
      title: t("todo.questions", { count: waiting, n: n(waiting) }),
      sub: t("todo.questionsSub"),
    },
    low.length > 0 && {
      href: "/seller/offers",
      Icon: PackageX,
      urgent: false,
      title:
        low[0]!.stock === 0
          ? t("todo.out", { name: low[0]!.product.title })
          : t("todo.low", { name: low[0]!.product.title, n: n(low[0]!.stock) }),
      sub: low.length > 1 ? t("todo.moreLow", { count: low.length - 1, n: n(low.length - 1) }) : "",
    },
    pending.length > 0 && {
      href: "/seller/products",
      Icon: Box,
      urgent: false,
      title: t("todo.inReview", { count: pending.length, n: n(pending.length) }),
      sub: pending[0]!.title,
    },
  ].filter((x) => !!x);

  const manageNote: Partial<Record<(typeof sellerLinks)[number]["key"], React.ReactNode>> = {
    offers: t("listings", { count: store.menu.offers, n: n(store.menu.offers) }),
    products: store.menu.pendingProducts
      ? t("inReviewCount", { n: n(store.menu.pendingProducts) })
      : undefined,
    packages: handle ? t("toHandleCount", { n: n(handle) }) : undefined,
    wallet: <Price cents={store.menu.availableCents} />,
    questions: waiting ? t("waitingCount", { n: n(waiting) }) : undefined,
    reviews: store.ratingCount
      ? formatNumber(store.rating, locale, { minimumFractionDigits: 1 })
      : undefined,
  };

  return (
    <div className="flex flex-col gap-3 md:hidden">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-[22px] leading-7 font-extrabold tracking-tight">
          {account("sellerPanel")}
        </h1>
        <span className="truncate text-[12.5px] text-text-label">{store.name}</span>
      </div>

      <section className={cn(mcard, "flex items-center gap-3 p-4")}>
        <StoreLogo store={store} className="size-13 rounded-[16px] bg-ink text-[17px]" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-base">{store.name}</b>
          <RatingLine store={store} className="text-[12.5px] text-text-label" />
        </span>
        <Link
          href="/seller/store"
          aria-label={t("editProfile")}
          className="flex size-11 flex-none items-center justify-center rounded-full bg-soft"
        >
          <Pencil className="size-4.5" strokeWidth={1.8} aria-hidden />
        </Link>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl bg-ink p-4.5 text-surface">
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-[12.5px] text-surface/75">{t("salesIn")}</span>
            <Price
              cents={dash.month.salesCents}
              className="text-[28px] font-extrabold tracking-[-0.02em]"
            />
            <span className="block text-xs text-surface/75">
              {t("monthSoFar", { from: month.from, to: month.to })}
            </span>
          </span>
          <span className="flex-none rounded-full bg-surface/12 px-2.5 py-1 text-[11.5px] font-bold whitespace-nowrap">
            {t("thirtyDays", { amount: formatPrice(total, locale) })}
          </span>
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
          <span>{short(dash.days[0]!.date)}</span>
          {best.salesCents > 0 && (
            <span>
              {t("bestDay", {
                day: short(best.date),
                amount: formatPrice(best.salesCents, locale),
              })}
            </span>
          )}
          <span>{short(dash.days.at(-1)!.date)}</span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        {[
          {
            href: "/seller/packages",
            label: t("toHandle"),
            value: t("packagesCount", { count: handle, n: n(handle) }),
            sub: t("paidChecking", {
              paid: n(dash.toHandle.paid),
              checking: n(dash.toHandle.checking),
            }),
          },
          {
            href: "/seller/wallet",
            label: t("available"),
            value: <Price cents={dash.wallet.availableCents} className="text-success-text" />,
            sub: t("readyToWithdraw"),
          },
          {
            href: "/seller/wallet",
            label: t("pending"),
            value: <Price cents={dash.wallet.pendingCents} />,
            sub: t("pendingSub"),
          },
          {
            href: "/seller/wallet",
            label: t("commission"),
            value: <Price cents={dash.month.commissionCents} />,
            sub: percent === undefined ? "" : t("ofMonthSales", { n: n(percent) }),
          },
        ].map((f) => (
          <Link key={f.label} href={f.href} className={cn(mcard, "flex flex-col gap-0.5 p-3.5")}>
            <span className="text-[12.5px] text-text-label">{f.label}</span>
            <b className="text-xl tracking-[-0.01em] tabular-nums">{f.value}</b>
            <span className="text-xs text-text-label">{f.sub}</span>
          </Link>
        ))}
      </div>

      <h2 className="mt-2 text-base font-extrabold">{t("todoTitle")}</h2>
      <section className={cn(mcard, "flex flex-col px-4 py-1")}>
        {todo.length === 0 ? (
          <p className="py-4 text-[13.5px] text-text-label">{t("nothingToDo")}</p>
        ) : (
          todo.map(({ href, Icon, urgent, title, sub }, i) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex min-h-15 items-center gap-3",
                i > 0 && "border-t border-line-divider",
              )}
            >
              <span
                className={cn(
                  "flex size-10 flex-none items-center justify-center rounded-md",
                  urgent ? "bg-brand-tint text-brand-deep" : "bg-page text-ink",
                )}
              >
                <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-[13px] leading-4.5">
                <b className="block text-[14.5px]">{title}</b>
                {sub && <span className="text-text-label">{sub}</span>}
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

      <h2 className="mt-2 text-base font-extrabold">{t("manage")}</h2>
      <nav aria-label={account("sellerPanel")} className={cn(mcard, "flex flex-col px-4 py-1")}>
        {sellerLinks
          .filter((l) => l.key !== "dashboard")
          .map(({ href, key, Icon }, i) => (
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
              {manageNote[key] && (
                <span className="text-[12.5px] text-text-label tabular-nums">
                  {manageNote[key]}
                </span>
              )}
              <ChevronRight
                className="size-4 text-line-strong rtl:-scale-x-100"
                strokeWidth={1.8}
                aria-hidden
              />
            </Link>
          ))}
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
