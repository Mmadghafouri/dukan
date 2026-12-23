"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { links } from "./account-menu";

// Home / Account / the open page, and the order on an order's page (desktop only)
export function AccountCrumbs() {
  const t = useTranslations("Account");
  const mobile = useTranslations("Mobile");
  const pathname = usePathname();
  // Become a seller sits under Requests
  const sell = pathname === "/account/sell";
  const page = links.find(
    ({ href, key }) =>
      (sell && key === "requests") ||
      (href !== "/account" && (pathname === href || pathname.startsWith(`${href}/`))),
  );
  const inner = sell
    ? t("becomeSeller")
    : page && pathname !== page.href
      ? decodeURIComponent(pathname.slice(page.href.length + 1))
      : null;
  return (
    <p className="text-[13px] text-text-label max-md:hidden">
      <Link href="/">{mobile("home")}</Link> /{" "}
      {page ? (
        <>
          <Link href="/account">{mobile("account")}</Link> /{" "}
          {inner ? (
            <>
              <Link href={page.href}>{t(page.key)}</Link> /{" "}
              <b dir={sell ? undefined : "ltr"} className="text-ink">
                {inner}
              </b>
            </>
          ) : (
            <b className="text-ink">{t(page.key)}</b>
          )}
        </>
      ) : (
        <b className="text-ink">{mobile("account")}</b>
      )}
    </p>
  );
}
