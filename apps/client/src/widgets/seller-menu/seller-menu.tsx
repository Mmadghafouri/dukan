"use client";

import {
  ArrowLeft,
  Box,
  ChevronRight,
  LayoutGrid,
  MessageCircleQuestion,
  Package,
  ShieldCheck,
  Star,
  Store,
  Tag,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/use-me";
import { type SellerStore, useSellerStore } from "@/modules/seller/use-seller";
import { Badge } from "@/ui/badge";

// The seller panel's pages, in the order of the seller frames' side menu
export const sellerLinks = [
  { href: "/seller/dashboard", key: "dashboard", Icon: LayoutGrid },
  { href: "/seller/offers", key: "offers", Icon: Tag },
  { href: "/seller/products", key: "products", Icon: Box },
  { href: "/seller/packages", key: "packages", Icon: Package },
  { href: "/seller/wallet", key: "wallet", Icon: Wallet },
  { href: "/seller/questions", key: "questions", Icon: MessageCircleQuestion },
  { href: "/seller/reviews", key: "reviews", Icon: Star },
  { href: "/seller/store", key: "store", Icon: Store },
] as const;
export type SellerPage = (typeof sellerLinks)[number]["key"];

const card = "rounded-2xl border border-line-card bg-surface";
const row =
  "relative flex min-h-10 w-full items-center gap-3 rounded-sm px-3 text-start text-sm text-text-body transition-colors duration-(--duration-fast) hover:bg-page";
const note = "text-xs font-medium text-text-label";

/** "KT" from Karimi Tech: the logo tile when the store has no logo. */
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** The store's logo, or its initials on a tile. */
export function StoreLogo({ store, className }: { store: SellerStore; className?: string }) {
  return (
    <span
      className={cn(
        "flex flex-none items-center justify-center overflow-hidden rounded-md bg-brand font-extrabold text-surface",
        className,
      )}
    >
      {store.logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
        <img src={store.logo} alt="" className="size-full object-cover" />
      ) : (
        initials(store.name)
      )}
    </span>
  );
}

/** What each page's row shows on its end: a count, a badge, the balance or the rating. */
export function MenuCount({ page, store }: { page: SellerPage; store: SellerStore }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  const { menu } = store;
  switch (page) {
    case "offers":
      return (
        <span className={note}>
          <Count value={menu.offers} />
        </span>
      );
    case "products":
      return menu.pendingProducts > 0 ? (
        <span className={note}>{t("pendingCount", { n: n(menu.pendingProducts) })}</span>
      ) : null;
    case "packages":
      return menu.toHandle > 0 ? (
        <Badge>
          <Count value={menu.toHandle} />
        </Badge>
      ) : null;
    case "questions":
      return menu.waitingQuestions > 0 ? (
        <Badge>
          <Count value={menu.waitingQuestions} />
        </Badge>
      ) : null;
    case "wallet":
      return <Price cents={menu.availableCents} className={note} />;
    case "reviews":
      return store.ratingCount > 0 ? (
        <span className={note}>
          <Count value={store.rating} options={{ maximumFractionDigits: 1 }} />
        </span>
      ) : null;
    default:
      return null;
  }
}

/** The store's rating line: star, average, reviews and happy buyers. */
export function RatingLine({ store, className }: { store: SellerStore; className?: string }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatNumber(v, locale);
  if (!store.ratingCount) return <span className={className}>{t("noReviews")}</span>;
  return (
    <span className={cn("flex flex-wrap items-center gap-x-1", className)}>
      <Star className="size-3.5 fill-amber text-amber" aria-hidden />
      <b className="text-ink tabular-nums">
        <Count value={store.rating} options={{ minimumFractionDigits: 1 }} />
      </b>
      <span>
        · {t("reviewsCount", { count: store.ratingCount, n: n(store.ratingCount) })} ·{" "}
        {t("happy", { n: n(store.happyPercent) })}
      </span>
    </span>
  );
}

// Beside every seller page on desktop (A v2 · Seller dashboard); mobile reaches the pages from
// the dashboard's Manage list (M-Sell-Dashboard).
export function SellerMenu() {
  const t = useTranslations("Seller");
  const account = useTranslations("Account");
  const pathname = usePathname();
  const { data: me } = useMe();
  const { data: store } = useSellerStore();

  if (!store || !me) {
    return <aside className="w-62 flex-none max-md:hidden" aria-busy />;
  }
  const admin = me.roles.includes("superadmin");
  const secondary = [
    { href: `/s/${store.slug}`, label: t("viewStorefront"), Icon: Store, tone: "" },
    { href: "/account", label: t("backToAccount"), Icon: ArrowLeft, tone: "" },
    admin
      ? {
          href: "/admin",
          label: account("adminPanel"),
          Icon: ShieldCheck,
          tone: "font-semibold text-navy-text",
        }
      : {
          href: "/account/requests",
          label: account("becomeAdmin"),
          Icon: ShieldCheck,
          tone: "font-semibold text-navy-text",
        },
  ];

  return (
    <aside className="flex w-62 flex-none flex-col gap-3 max-md:hidden">
      <div className={cn(card, "flex flex-col gap-3 p-4")}>
        <div className="flex items-center gap-3">
          <StoreLogo store={store} className="size-11 rounded-md text-[15px]" />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[14.5px]">{store.name}</b>
            <span className="text-[12.5px] text-text-label">{account("sellerPanel")}</span>
          </span>
        </div>
        <RatingLine
          store={store}
          className="border-t border-line-divider pt-2.5 text-[12.5px] text-text-support"
        />
      </div>

      <nav aria-label={account("sellerPanel")} className={cn(card, "flex flex-col gap-0.5 p-2")}>
        {sellerLinks.map(({ href, key, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                row,
                active && "overflow-hidden bg-soft font-bold text-ink hover:bg-soft",
              )}
            >
              {active && <span aria-hidden className="absolute inset-y-0 start-0 w-0.75 bg-ink" />}
              <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
              <span className="flex-1">{t(`pages.${key}`)}</span>
              <MenuCount page={key} store={store} />
            </Link>
          );
        })}
      </nav>

      <div className={cn(card, "flex flex-col gap-0.5 p-2")}>
        {secondary.map(({ href, label, Icon, tone }) => (
          <Link key={href} href={href} className={cn(row, tone)}>
            <Icon
              className={cn("size-4.5", Icon === ArrowLeft && "rtl:-scale-x-100")}
              strokeWidth={1.8}
              aria-hidden
            />
            <span className="flex-1">{label}</span>
            {tone && (
              <ChevronRight className="size-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
            )}
          </Link>
        ))}
      </div>
    </aside>
  );
}

// Home / Seller panel / the open page (desktop only)
export function SellerCrumbs() {
  const t = useTranslations("Seller");
  const account = useTranslations("Account");
  const mobile = useTranslations("Mobile");
  const pathname = usePathname();
  const page = sellerLinks.find(({ href }) => pathname === href);
  return (
    <p className="text-[13px] text-text-label max-md:hidden">
      <Link href="/">{mobile("home")}</Link> /{" "}
      <Link href="/seller/dashboard">{account("sellerPanel")}</Link>
      {page && (
        <>
          {" "}
          / <b className="text-ink">{t(`pages.${page.key}`)}</b>
        </>
      )}
    </p>
  );
}
