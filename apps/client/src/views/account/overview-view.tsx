"use client";

import { ShieldCheck, Truck, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Price } from "@/components/price";
import { formatDate, formatMonth, formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { orderGroup, useOrders } from "@/modules/orders/use-orders";
import { useAdminRequest } from "@/modules/requests/use-requests";
import { useWallet } from "@/modules/wallet/use-wallet";
import { buttonVariants } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { card, OrderPill } from "@/views/orders/parts";

const tileLink = "font-bold text-brand hover:text-brand-deep";

/**
 * The account's overview (A v2 · Account overview): wallet, orders on the way and the latest
 * orders, and Admin access (the Become an admin request). On mobile
 * the Account tab (the side menu) shows the wallet and counts, so this page is desktop only.
 */
export function OverviewView() {
  const t = useTranslations("Account");
  const to = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { data: me } = useMe();
  const { data: wallet } = useWallet();
  const { data: orders } = useOrders();
  if (!me) return null;

  const onTheWay = orders?.filter((o) => orderGroup(o.status) === "way") ?? [];
  const recent = orders?.slice(0, 3) ?? [];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight max-md:sr-only">
            {t("hi", { name: me.name.split(" ")[0] })}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:hidden">
            {t("memberSince", { date: formatMonth(me.createdAt, locale) })}
          </p>
        </div>
        <Link href="/" className={buttonVariants({ className: "max-md:hidden" })}>
          {t("keepShopping")}
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3.5 max-md:hidden">
        <section className={cn(card, "flex flex-col gap-2.5 p-4.5")}>
          <span className="flex items-center gap-2 text-[13px] text-text-label">
            <Wallet className="size-4" strokeWidth={1.8} aria-hidden />
            {t("walletBalance")}
          </span>
          {wallet ? (
            <Price
              cents={wallet.availableCents}
              className="text-[26px] font-extrabold tracking-[-0.02em]"
            />
          ) : (
            <Skeleton className="h-8 w-28" />
          )}
          <span className="flex items-center justify-between gap-2 text-[12.5px] text-text-label">
            {t("readyToSpend")}
            <Link href="/account/wallet#deposit" className={tileLink}>
              {t("topUp")}
            </Link>
          </span>
        </section>
        <section className={cn(card, "flex flex-col gap-2.5 p-4.5")}>
          <span className="flex items-center gap-2 text-[13px] text-text-label">
            <Truck className="size-4" strokeWidth={1.8} aria-hidden />
            {t("onTheWayTile")}
          </span>
          {orders ? (
            <b className="text-[26px] tracking-[-0.02em] tabular-nums">
              {t("ordersCount", { count: onTheWay.length, n: n(onTheWay.length) })}
            </b>
          ) : (
            <Skeleton className="h-8 w-28" />
          )}
          <span className="flex items-center justify-between gap-2 text-[12.5px] text-text-label">
            <bdi dir="ltr">{onTheWay.map((o) => o.number).join(", ") || "—"}</bdi>
            {onTheWay.length > 0 && (
              <Link
                href={
                  onTheWay.length === 1
                    ? `/account/orders/${onTheWay[0]!.number}`
                    : "/account/orders"
                }
                className={tileLink}
              >
                {t("track")}
              </Link>
            )}
          </span>
        </section>
        <AdminTile admin={me.roles.includes("superadmin")} />
      </div>

      <section className={cn(card, "overflow-hidden max-md:hidden")}>
        <div className="flex items-center justify-between gap-3 px-5 py-4.5">
          <h2 className="text-xl font-extrabold tracking-[-0.02em]">{t("recentOrders")}</h2>
          <Link href="/account/orders" className={cn(tileLink, "text-[13.5px]")}>
            {t("allOrders")}
          </Link>
        </div>
        {!orders ? (
          <Skeleton className="mx-5 mb-5 h-40" />
        ) : recent.length === 0 ? (
          <p className="border-t border-line-divider px-5 py-10 text-center text-[13.5px] text-text-label">
            {to("noneYet")}
          </p>
        ) : (
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-page text-xs text-text-label">
                {(["order", "placed", "items", "total", "status"] as const).map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className={cn(
                      "border-y border-line-card px-4 py-3 font-semibold",
                      col === "total" ? "text-end" : "text-start",
                    )}
                  >
                    {to(`cols.${col}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recent.map((o) => {
                const items = o.packages.flatMap((p) => p.items);
                return (
                  <tr key={o.number} className="border-b border-line-divider last:border-0">
                    <th scope="row" className="px-4 py-3.5 text-start font-bold">
                      <Link
                        href={`/account/orders/${o.number}`}
                        dir="ltr"
                        className="hover:text-brand"
                      >
                        {o.number}
                      </Link>
                    </th>
                    <td className="px-4 py-3.5 text-text-support">
                      {formatDate(o.createdAt, locale)}
                    </td>
                    <td className="px-4 py-3.5 text-text-body">
                      {items.length > 1
                        ? t("itemPlus", { title: items[0]?.title ?? "", n: n(items.length - 1) })
                        : items[0]?.title}
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <Price cents={o.totalCents} className="font-bold" />
                    </td>
                    <td className="px-4 py-3.5">
                      <OrderPill status={o.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

/** Admin access: the Become an admin request's status, and where to see it. */
function AdminTile({ admin }: { admin: boolean }) {
  const t = useTranslations("Account");
  const tr = useTranslations("Requests");
  const locale = useLocale() as Locale;
  const { data: request, isPending } = useAdminRequest();
  const status = admin ? "approved" : request?.status === "pending" ? "pending" : "notSent";
  return (
    <section className={cn(card, "flex flex-col gap-2.5 p-4.5")}>
      <span className="flex items-center justify-between gap-2 text-[13px] text-text-label">
        <span className="flex items-center gap-2">
          <ShieldCheck className="size-4" strokeWidth={1.8} aria-hidden />
          {t("adminAccess")}
        </span>
        {!isPending && <StatusPill status={status}>{tr(`status.${status}`)}</StatusPill>}
      </span>
      {isPending ? (
        <Skeleton className="h-8 w-28" />
      ) : (
        <b className="text-[15px] leading-snug">
          {admin
            ? t("adminTileYou")
            : request?.status === "pending"
              ? tr("subSent", { date: formatDate(request.createdAt, locale) })
              : t("adminTileNone")}
        </b>
      )}
      <span className="mt-auto flex justify-end text-[12.5px]">
        <Link href={admin ? "/admin" : "/account/requests"} className={tileLink}>
          {admin
            ? t("adminPanel")
            : request?.status === "pending"
              ? t("viewRequest")
              : t("becomeAdmin")}
        </Link>
      </span>
    </section>
  );
}
