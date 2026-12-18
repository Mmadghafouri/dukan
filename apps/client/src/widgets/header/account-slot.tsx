"use client";

import { User } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useMe } from "@/modules/auth/use-me";
import { Skeleton } from "@/ui/skeleton";

// Sign in for visitors; the account pill (avatar, first name) once signed in.
// shortcut: the pill shows no wallet balance until wallets exist (phase 5).
export function AccountSlot() {
  const t = useTranslations("Header");
  const { data: me, isPending } = useMe();

  if (isPending) return <Skeleton className="mx-1 h-10 w-28 rounded-full" />;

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
  const initials = me.name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <Link
      href="/account"
      aria-label={t("account", { name: me.name })}
      className="mx-1 flex h-10 items-center gap-2 rounded-full border border-line-control bg-surface ps-1 pe-3 text-[13.5px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:border-text-label"
    >
      {me.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
        <img src={me.avatarUrl} alt="" className="size-8 rounded-full object-cover" />
      ) : (
        <span
          aria-hidden
          className="flex size-8 items-center justify-center rounded-full bg-navy text-xs font-extrabold text-surface"
        >
          {initials}
        </span>
      )}
      <span className="max-w-24 truncate">{firstName}</span>
    </Link>
  );
}
