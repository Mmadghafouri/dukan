"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { links } from "./account-menu";

// Home / Account / the open page (desktop only)
export function AccountCrumbs() {
  const t = useTranslations("Account");
  const mobile = useTranslations("Mobile");
  const pathname = usePathname();
  const page = links.find(({ href }) => href !== "/account" && href === pathname);
  return (
    <p className="text-[13px] text-text-label max-md:hidden">
      <Link href="/">{mobile("home")}</Link> /{" "}
      {page ? (
        <>
          <Link href="/account">{mobile("account")}</Link> /{" "}
          <b className="text-ink">{t(page.key)}</b>
        </>
      ) : (
        <b className="text-ink">{mobile("account")}</b>
      )}
    </p>
  );
}
