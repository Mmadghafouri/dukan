"use client";

import { PreviewCard } from "@base-ui/react/preview-card";
import { LogOut, Shield, Store, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Avatar } from "@/components/avatar";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { useSignOut } from "@/modules/auth/use-sign-out";
import { useLists } from "@/modules/lists/use-lists";
import { useNotifications } from "@/modules/notifications/use-notifications";
import { orderGroup, useOrders } from "@/modules/orders/use-orders";
import { useWallet } from "@/modules/wallet/use-wallet";
import { buttonVariants } from "@/ui/button";
import { floatingClass } from "@/ui/popover";
import { Skeleton } from "@/ui/skeleton";
import { links } from "@/widgets/account-menu/account-menu";

// Sign in for visitors; the account pill (avatar, first name, wallet balance) once signed in.
const noChange = () => () => {};

export function AccountSlot() {
  const t = useTranslations("Header");
  const { data: me, isPending } = useMe();
  const { data: wallet } = useWallet();

  // The header can hydrate after another part of the page has loaded the account; it must still
  // start from the server's skeleton
  const hydrated = useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );

  if (isPending || !hydrated) return <Skeleton className="mx-1 h-10 w-28 rounded-full" />;

  if (!me) {
    return (
      <Link
        href="/signin"
        className="mx-1.5 flex h-10 items-center gap-2 rounded-sm border border-line-control px-4 text-[13.5px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:border-text-label"
      >
        <User className="size-4.5" strokeWidth={1.8} aria-hidden />
        {t("signIn")}
      </Link>
    );
  }

  const firstName = me.name.split(" ")[0];

  // Hovering the pill opens the account card (S-Account); clicking it still opens /account
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger
        delay={200}
        render={<Link href="/account" />}
        aria-label={t("account", { name: me.name })}
        className="mx-1 flex h-10 items-center gap-2 rounded-full border border-line-control bg-surface ps-1 pe-3 text-[13.5px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:border-text-label data-popup-open:border-text-label"
      >
        <Avatar name={me.name} url={me.avatarUrl} className="size-8 text-xs" />
        <span className="max-w-24 truncate">{firstName}</span>
        {wallet && (
          <Price cents={wallet.availableCents} className="text-xs font-bold text-text-label" />
        )}
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner align="end" sideOffset={10} collisionPadding={16} className="z-50">
          <PreviewCard.Popup
            className={cn(
              floatingClass,
              "w-90 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[18px]",
            )}
          >
            <AccountCard />
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

// The card's rows, in the order of S-Account
const rows = ["orders", "lists", "addresses", "notifications", "recent", "profile"] as const;
const iconOf = Object.fromEntries(links.map((l) => [l.key, l.Icon]));
const note = "text-xs text-text-label";

// Mounted only while the card is open, so its counts load on hover, not on every page
function AccountCard() {
  const t = useTranslations("Header");
  const account = useTranslations("Account");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const { data: me } = useMe();
  const { data: wallet } = useWallet();
  const { data: orders } = useOrders();
  const unread = useNotifications("all", 5).data?.pages[0]?.unreadCount ?? 0;
  const lists = useLists().data?.length ?? 0;
  const signOut = useSignOut();
  if (!me) return null;
  const seller = me.roles.includes("seller");
  const onTheWay = orders?.filter((o) => orderGroup(o.status) === "way").length ?? 0;
  const hrefOf = Object.fromEntries(links.map((l) => [l.key, l.href]));

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line-divider p-4.5">
        <Avatar name={me.name} url={me.avatarUrl} className="size-12 text-base" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px]">{me.name}</b>
          {me.email && (
            // Left to right in every language, so a long address is cut at its end
            <span dir="ltr" className="block truncate text-[12.5px] text-text-label rtl:text-end">
              {me.email}
            </span>
          )}
        </span>
        {seller && (
          <span className="flex-none rounded-full bg-navy-tint px-2 py-0.75 text-[11px] font-bold text-navy-text">
            {account("seller")}
          </span>
        )}
      </div>

      {wallet && (
        <div className="mx-3.5 mt-3.5 mb-1.5 flex items-center gap-3 rounded-2xl bg-ink p-4 text-surface">
          <span className="flex-1">
            <span className="block text-xs text-surface/70">{account("walletBalance")}</span>
            <Price
              cents={wallet.availableCents}
              className="text-2xl font-extrabold tracking-[-0.02em]"
            />
          </span>
          <Link
            href="/account/wallet#deposit"
            className={buttonVariants({
              size: "44",
              className: "h-9.5 rounded-[10px] px-3.5",
            })}
          >
            {account("topUp")}
          </Link>
        </div>
      )}

      <nav aria-label={account("overview")} className="flex flex-col px-2 py-1.5">
        {rows.map((key) => {
          const Icon = iconOf[key]!;
          return (
            <Link
              key={key}
              href={hrefOf[key]!}
              className="flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm transition-colors duration-(--duration-fast) hover:bg-page"
            >
              <Icon className="size-4.75 text-text-body" strokeWidth={1.8} aria-hidden />
              <span className="flex-1">{account(key)}</span>
              {key === "orders" && onTheWay > 0 && (
                <span className={note}>{account("onTheWay", { n: n(onTheWay) })}</span>
              )}
              {key === "lists" && lists > 0 && (
                <span className={note}>{account("listsCount", { count: lists, n: n(lists) })}</span>
              )}
              {key === "notifications" && unread > 0 && (
                <span className={note}>{t("newCount", { n: n(unread) })}</span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mx-3.5 mb-2.5 grid grid-cols-2 gap-2">
        <Link
          href={seller ? "/seller/dashboard" : "/account/sell"}
          className="flex h-10.5 items-center justify-center gap-1.5 rounded-[12px] bg-brand-tint text-[13px] font-bold text-brand-deep"
        >
          <Store className="size-4" strokeWidth={2} aria-hidden />
          {seller ? account("sellerPanel") : account("becomeSeller")}
        </Link>
        <Link
          href="/account/requests"
          className="flex h-10.5 items-center justify-center gap-1.5 rounded-[12px] bg-soft text-[13px] font-bold"
        >
          <Shield className="size-4" strokeWidth={2} aria-hidden />
          {account("requests")}
        </Link>
      </div>

      <button
        type="button"
        onClick={() => signOut.isPending || signOut.mutate()}
        className="flex w-full cursor-pointer items-center gap-2.5 border-t border-line-divider px-5 py-3.5 text-sm font-semibold text-brand-deep hover:bg-page"
      >
        <LogOut className="size-4.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        {account("signOut")}
      </button>
    </>
  );
}
