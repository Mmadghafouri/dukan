"use client";

import { LogOut, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { useHydrated } from "@/lib/use-hydrated";
import { useMe } from "@/modules/auth/use-me";
import { useSignOut } from "@/modules/auth/use-sign-out";
import { useLists } from "@/modules/lists/use-lists";
import { useNotifications } from "@/modules/notifications/use-notifications";
import { orderGroup, useOrders } from "@/modules/orders/use-orders";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { Skeleton } from "@/ui/skeleton";
import { links } from "@/widgets/account-menu/account-menu";

// Sign in for visitors; the account pill (avatar, first name) once signed in.
export function AccountSlot() {
  const t = useTranslations("Header");
  const { data: me, isPending } = useMe();
  const [open, setOpen] = useState(false);

  const hydrated = useHydrated();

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

  // Clicking the pill opens the account card (S-Account)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={t("account", { name: me.name })}
        className="mx-1 flex h-10 cursor-pointer items-center gap-2 rounded-full border border-line-control bg-surface ps-1 pe-3 text-[13.5px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:border-text-label data-popup-open:border-text-label"
      >
        <Avatar name={me.name} url={me.avatarUrl} className="size-8 text-xs" />
        {/* Trimmed to cap height and baseline so the letters sit in the middle; the even padding
            keeps descenders inside the truncate clip */}
        <span className="max-w-24 truncate py-1 [text-box:trim-both_cap_alphabetic]">
          {firstName}
        </span>
      </PopoverTrigger>
      <PopoverContent sideOffset={10} className="w-76 overflow-hidden rounded-[18px] p-0">
        <AccountCard close={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

// The card's rows, in the order of S-Account
const rows = [
  "overview",
  "orders",
  "lists",
  "addresses",
  "notifications",
  "recent",
  "profile",
] as const;
const iconOf = Object.fromEntries(links.map((l) => [l.key, l.Icon]));
const hrefOf = Object.fromEntries(links.map((l) => [l.key, l.href]));
const note = "text-xs text-text-label";

// Mounted only while the card is open, so its counts load on open, not on every page
function AccountCard({ close }: { close: () => void }) {
  const t = useTranslations("Header");
  const account = useTranslations("Account");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const { data: me } = useMe();
  const { data: orders } = useOrders();
  const unread = useNotifications("all", 5).data?.pages[0]?.unreadCount ?? 0;
  const lists = useLists().data?.length ?? 0;
  const signOut = useSignOut();
  if (!me) return null;
  const onTheWay = orders?.filter((o) => orderGroup(o.status) === "way").length ?? 0;

  return (
    <>
      <Link
        href="/account"
        onClick={close}
        className="flex items-center gap-3 border-b border-line-divider p-4.5 transition-colors duration-(--duration-fast) hover:bg-page"
      >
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
        {me.roles.includes("seller") && (
          <span className="flex-none rounded-full bg-navy-tint px-2 py-0.75 text-[11px] font-bold text-navy-text">
            {account("seller")}
          </span>
        )}
      </Link>

      <nav aria-label={account("overview")} className="flex flex-col px-2 py-1.5">
        {rows.map((key) => {
          const Icon = iconOf[key]!;
          return (
            <Link
              key={key}
              href={hrefOf[key]!}
              onClick={close}
              className="flex items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors duration-(--duration-fast) hover:bg-page"
            >
              <Icon className="size-4.75 text-text-body" strokeWidth={1.8} aria-hidden />
              <span className="flex-1">{account(key === "overview" ? "myAccount" : key)}</span>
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
