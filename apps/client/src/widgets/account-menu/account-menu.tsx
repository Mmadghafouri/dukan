"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  Heart,
  History,
  LayoutGrid,
  LogOut,
  MapPin,
  MessageCircleQuestion,
  MessageSquareText,
  Package,
  Shield,
  ShieldCheck,
  Store,
  User,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Avatar } from "@/components/avatar";
import { getPathname, Link, usePathname } from "@/i18n/navigation";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { useLists } from "@/modules/lists/use-lists";
import { useNotifications } from "@/modules/notifications/use-notifications";
import { orderGroup, useOrders } from "@/modules/orders/use-orders";
import { useToReview } from "@/modules/reviews/use-reviews";
import { useWallet } from "@/modules/wallet/use-wallet";
import { Price } from "@/components/price";
import { formatMonth, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { Badge } from "@/ui/badge";
import { buttonVariants } from "@/ui/button";
import { notify } from "@/ui/toaster";
import { LanguageSheet } from "./language-sheet";

// Each account page adds its row here when it is built, in the order of A v2 · Account.
export const links = [
  { href: "/account", key: "overview", Icon: LayoutGrid },
  { href: "/account/orders", key: "orders", Icon: Package },
  { href: "/account/wallet", key: "wallet", Icon: Wallet },
  { href: "/account/lists", key: "lists", Icon: Heart },
  { href: "/account/recent", key: "recent", Icon: History },
  { href: "/account/reviews", key: "reviews", Icon: MessageSquareText },
  { href: "/account/questions", key: "questions", Icon: MessageCircleQuestion },
  { href: "/account/addresses", key: "addresses", Icon: MapPin },
  { href: "/account/notifications", key: "notifications", Icon: Bell },
  { href: "/account/requests", key: "requests", Icon: Shield },
  { href: "/account/profile", key: "profile", Icon: User },
] as const;

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";
const list = "flex flex-col gap-0.5 p-2 max-md:gap-0 max-md:px-4 max-md:py-1";
// 40 px rows in the side menu, 52 px rows with an icon tile on the Account tab
const row =
  "relative flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-start text-sm text-text-body transition-colors duration-(--duration-fast) hover:bg-page max-md:min-h-13 max-md:px-0 max-md:text-[14.5px] max-md:font-semibold max-md:text-ink";
const count = "text-xs font-semibold text-text-label max-md:text-[13px]";
const tile =
  "flex flex-none items-center justify-center max-md:size-9 max-md:rounded-md max-md:bg-page";

// Three cards: who, where to, and secondary links. Beside every account page on desktop; on
// mobile it is the Account tab itself (M-Account), so inner pages hide it.
export function AccountMenu() {
  const t = useTranslations("Account");
  const mobile = useTranslations("Mobile");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const { data: me } = useMe();
  const { data: wallet } = useWallet();
  const { data: orders } = useOrders();
  const unread = useNotifications("all", 5).data?.pages[0]?.unreadCount ?? 0;
  const lists = useLists().data?.length ?? 0;
  const toWrite = useToReview().data?.length ?? 0;
  const onTheWay = orders?.filter((o) => orderGroup(o.status) === "way") ?? [];

  const signOut = useMutation({
    mutationFn: async () => {
      const { response } = await api.POST("/api/auth/signout");
      if (!response.ok) throw new Error(`POST /api/auth/signout answered ${response.status}`);
    },
    // A full page load, so nothing of this account stays in memory for the next one
    onSuccess: () => window.location.assign(getPathname({ href: "/", locale })),
    onError: () => notify.error(t("signOutFailed")),
  });

  if (!me) return null;
  const seller = me.roles.includes("seller");

  return (
    <aside
      className={cn(
        "flex flex-col gap-3 md:w-62 md:flex-none",
        pathname !== "/account" && "max-md:hidden",
      )}
    >
      <div className={cn(card, "flex items-center gap-3 p-4")}>
        <Avatar
          name={me.name}
          url={me.avatarUrl}
          className="size-11 text-sm max-md:size-14 max-md:text-lg"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-bold max-md:text-[17px]">{me.name}</p>
          {me.email && (
            // Left to right in every language, so a long address is cut at its end
            <p dir="ltr" className="truncate text-[12.5px] text-text-label rtl:text-end">
              {me.email}
            </p>
          )}
          <p className="text-[12.5px] text-text-label md:hidden">
            {t("memberSince", { date: formatMonth(me.createdAt, locale) })}
          </p>
        </div>
        {seller && (
          <span className="flex-none rounded-full bg-navy-tint px-2 py-0.75 text-[11px] font-bold text-navy-text">
            {t("seller")}
          </span>
        )}
      </div>

      {/* The Account tab's wallet and counts (M-Account); the overview shows them on desktop */}
      <div className="flex flex-col gap-3 md:hidden">
        {wallet && (
          <section className="flex items-center gap-3 rounded-3xl bg-ink p-4 text-surface">
            <span className="flex-1">
              <span className="block text-[12.5px] text-surface/75">{t("walletBalance")}</span>
              <Price
                cents={wallet.availableCents}
                className="text-[26px] font-extrabold tracking-[-0.02em]"
              />
            </span>
            <Link
              href="/account/wallet#deposit"
              className={buttonVariants({ size: "44", className: "rounded-[14px] px-4" })}
            >
              {t("topUp")}
            </Link>
          </section>
        )}
        {orders && (
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            <Link
              href={
                onTheWay.length === 1 ? `/account/orders/${onTheWay[0]!.number}` : "/account/orders"
              }
              className="flex flex-col items-center gap-0.5 rounded-3xl bg-surface px-2 py-3.5 text-center"
            >
              <span className="text-[12.5px] text-text-label">{t("onTheWayTile")}</span>
              <b className="text-xl tabular-nums">{formatNumber(onTheWay.length, locale)}</b>
              <span dir="ltr" className="text-[11.5px] text-text-label">
                {onTheWay[0]?.number ?? "—"}
              </span>
            </Link>
          </div>
        )}
      </div>

      <nav aria-label={mobile("account")} className={cn(card, list)}>
        {links.map(({ href, key, Icon }) => {
          // An order's page keeps Orders lit; Become a seller keeps Requests lit
          const active =
            pathname === href ||
            (href !== "/account" && pathname.startsWith(`${href}/`)) ||
            (key === "requests" && pathname === "/account/sell");
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                row,
                // Overview is the Account tab itself on mobile
                href === "/account" && "max-md:hidden",
                active && "overflow-hidden bg-soft font-bold text-ink hover:bg-soft",
              )}
            >
              {active && <span aria-hidden className="absolute inset-y-0 start-0 w-0.75 bg-ink" />}
              <span className={tile}>
                <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              </span>
              <span className="flex-1">{t(key)}</span>
              {key === "orders" && onTheWay.length > 0 && (
                <span className="text-xs font-semibold text-text-label max-md:text-[13px]">
                  {t("onTheWay", { n: formatNumber(onTheWay.length, locale) })}
                </span>
              )}
              {key === "lists" && lists > 0 && (
                <span className={count}>
                  {t("listsCount", { count: lists, n: formatNumber(lists, locale) })}
                </span>
              )}
              {key === "reviews" && toWrite > 0 && (
                <span className={count}>{t("toWrite", { n: formatNumber(toWrite, locale) })}</span>
              )}
              {key === "notifications" && unread > 0 && (
                <Badge>{formatNumber(unread, locale)}</Badge>
              )}
              {key === "wallet" && wallet && (
                <Price
                  cents={wallet.availableCents}
                  className="text-xs font-semibold text-text-label max-md:text-[13px]"
                />
              )}
            </Link>
          );
        })}
      </nav>

      <div className={cn(card, list)}>
        {/* Seller panel or Become a seller, then Become an admin (A v2 · Requests) */}
        {(seller
          ? [
              {
                href: "/seller/dashboard",
                label: t("sellerPanel"),
                Icon: Store,
                tone: "text-brand-deep",
              },
            ]
          : [
              {
                href: "/account/sell",
                label: t("becomeSeller"),
                Icon: Store,
                tone: "text-brand-deep",
              },
            ]
        )
          .concat(
            me.roles.includes("superadmin")
              ? [
                  {
                    href: "/admin",
                    label: t("adminPanel"),
                    Icon: ShieldCheck,
                    tone: "text-navy-text",
                  },
                ]
              : [
                  {
                    href: "/account/requests",
                    label: t("becomeAdmin"),
                    Icon: ShieldCheck,
                    tone: "text-navy-text",
                  },
                ],
          )
          .map(({ href, label, Icon, tone }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={cn(row, "font-semibold", tone)}
            >
              <span className={tile}>
                <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              </span>
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
            </Link>
          ))}
        <button
          type="button"
          onClick={() => signOut.isPending || signOut.mutate()}
          className={cn(row, "max-md:hover:bg-transparent")}
        >
          <span className={tile}>
            <LogOut className="size-4.5 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
          </span>
          {t("signOut")}
        </button>
      </div>

      <LanguageSheet />
    </aside>
  );
}
