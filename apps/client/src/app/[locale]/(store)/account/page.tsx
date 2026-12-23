"use client";

import { useTranslations } from "next-intl";
import { useMe } from "@/modules/auth/use-me";

// shortcut: only the greeting until the overview's cards and orders are built (5.26).
// On mobile the side menu is the whole Account tab, so the title is for screen readers only.
export default function AccountPage() {
  const t = useTranslations("Account");
  const { data: me } = useMe();
  if (!me) return null;
  return (
    <h1 className="text-3xl font-extrabold tracking-tight max-md:sr-only">
      {t("hi", { name: me.name.split(" ")[0] })}
    </h1>
  );
}
