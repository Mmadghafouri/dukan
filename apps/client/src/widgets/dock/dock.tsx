"use client";

import { House, LayoutGrid, ShoppingBag, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { CartCount } from "@/modules/cart/cart-count";
import { useCart } from "@/modules/cart/use-cart";

const tabs = [
  { href: "/", key: "home", Icon: House },
  { href: "/categories", key: "categories", Icon: LayoutGrid },
  { href: "/cart", key: "cart", Icon: ShoppingBag },
  { href: "/account", key: "account", Icon: User },
] as const;

// Mobile floating dock (M-Home): four equal tabs; the ink pill slides to the active one.
// Pages that are not a tab show no active tab. The Cart tab carries the cart count.
// The pill is one element moved by a CSS transform to the tab's slot, never measured: a shared
// layout animation measured it while the new page scrolled to the top, and it flew in from below.
export function Dock() {
  const t = useTranslations("Mobile");
  const tc = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const count = useCart().data?.count ?? 0;
  const at = tabs.findIndex(
    ({ href }) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)),
  );
  // On a page that is not a tab the pill fades out where it was, and comes back from there
  const [slot, setSlot] = useState(Math.max(at, 0));
  if (at >= 0 && at !== slot) setSlot(at);

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-4 bottom-4 z-40 flex h-16.5 gap-1 rounded-[27px] bg-surface p-1.75 shadow-float md:hidden"
    >
      {/* A quarter of the row less the gaps; each step moves it one tab plus one gap (4px).
          Mirrored in right-to-left. Hidden on pages that are not a tab. */}
      <span
        aria-hidden
        style={{ "--at": slot } as React.CSSProperties}
        className={cn(
          "absolute start-1.75 top-1.75 h-13 w-[calc((100%-0.875rem-0.75rem)/4)] rounded-[20px] bg-ink",
          "translate-x-[calc(var(--at)*(100%+0.25rem))] rtl:-translate-x-[calc(var(--at)*(100%+0.25rem))]",
          "transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          at < 0 && "opacity-0",
        )}
      />
      {tabs.map(({ href, key, Icon }, i) => {
        const active = i === at;
        return (
          <Link
            key={key}
            href={href}
            id={key === "cart" ? "dock-cart" : undefined}
            aria-current={active ? "page" : undefined}
            aria-label={
              key === "cart" ? tc("label", { count, n: formatNumber(count, locale) }) : undefined
            }
            className={cn(
              "relative flex h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.75 rounded-[20px] text-[11px] leading-3.5 font-semibold text-text-label transition-colors duration-(--duration-fast)",
              active && "font-bold text-surface",
            )}
          >
            <Icon className="relative size-5" strokeWidth={1.8} aria-hidden />
            <span className="relative max-w-full truncate">{t(key)}</span>
            {key === "cart" && (
              <CartCount count={count} className="start-[calc(50%+2px)] top-0.75" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
