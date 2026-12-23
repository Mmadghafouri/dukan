"use client";

import { User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Avatar } from "@/components/avatar";
import { Link } from "@/i18n/navigation";
import { Price } from "@/components/price";
import { useMe } from "@/modules/auth/use-me";
import { useWallet } from "@/modules/wallet/use-wallet";
import { Skeleton } from "@/ui/skeleton";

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

  return (
    <Link
      href="/account"
      aria-label={t("account", { name: me.name })}
      className="mx-1 flex h-10 items-center gap-2 rounded-full border border-line-control bg-surface ps-1 pe-3 text-[13.5px] font-semibold text-ink transition-colors duration-(--duration-fast) hover:border-text-label"
    >
      <Avatar name={me.name} url={me.avatarUrl} className="size-8 text-xs" />
      <span className="max-w-24 truncate">{firstName}</span>
      {wallet && (
        <Price cents={wallet.availableCents} className="text-xs font-bold text-text-label" />
      )}
    </Link>
  );
}
