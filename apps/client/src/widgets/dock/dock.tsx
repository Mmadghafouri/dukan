"use client";

import { House, LayoutGrid, ShoppingBag, User } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", key: "home", Icon: House },
  { href: "/categories", key: "categories", Icon: LayoutGrid },
  { href: "/cart", key: "cart", Icon: ShoppingBag },
  { href: "/account", key: "account", Icon: User },
] as const;

// Mobile floating dock (M-Home): four equal tabs; the ink pill slides to the active one.
// Pages that are not a tab show no active tab. Cart count joins it with the cart (phase 5).
export function Dock() {
  const t = useTranslations("Mobile");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-4 bottom-4 z-40 flex h-16.5 gap-1 rounded-[27px] bg-surface p-1.75 shadow-float md:hidden"
    >
      {tabs.map(({ href, key, Icon }) => {
        const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.75 rounded-[20px] text-[11px] leading-3.5 font-semibold text-text-label transition-colors duration-(--duration-fast)",
              active && "font-bold text-surface",
            )}
          >
            {active && (
              <motion.span
                layoutId="dock-pill"
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="absolute inset-0 rounded-[20px] bg-ink"
              />
            )}
            <Icon className="relative size-5" strokeWidth={1.8} aria-hidden />
            <span className="relative max-w-full truncate">{t(key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
