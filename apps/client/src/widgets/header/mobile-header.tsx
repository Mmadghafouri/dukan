"use client";

import { Bell, ChevronLeft, Heart, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/logo";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useShare } from "@/lib/use-share";
import { MobileSearch } from "@/widgets/search/mobile-search";

// Tab roots show the logo instead of Back (PRD, Mobile)
const roots = ["/", "/categories", "/account"];

const iconButton =
  "relative flex size-11 flex-none items-center justify-center rounded-full bg-surface text-ink";

// Mobile sticky header shared by every page (M-Products, M-Account): Back or the logo,
// the search pill, then bell and heart (share and heart on the product page, M-Product).
export function MobileHeader() {
  const t = useTranslations("Mobile");
  const pathname = usePathname();
  const router = useRouter();
  const share = useShare();
  const isRoot = roots.includes(pathname);

  // Home (M-Home): the logo and bell, then a taller search pill; it scrolls away with the page.
  // shortcut: the wordmark stands where "Deliver to" goes once addresses exist (phase 5).
  if (pathname === "/") {
    return (
      <header className="flex flex-col gap-4 px-5 pt-4 md:hidden">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label={t("home")}>
            <Logo />
          </Link>
          <Link href="/notifications" aria-label={t("notifications")} className={iconButton}>
            <Bell className="size-5" strokeWidth={1.8} aria-hidden />
          </Link>
        </div>
        <MobileSearch className="h-12 flex-none gap-2.5 rounded-[16px] px-4 text-sm" />
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 bg-page px-5 pt-4 pb-2 md:hidden">
      {isRoot ? (
        <Link href="/" aria-label={t("home")} className="flex-none">
          <Logo mark />
        </Link>
      ) : (
        <button
          type="button"
          aria-label={t("back")}
          // A page opened straight from a link has nowhere to go back to, so it goes home.
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className={iconButton}
        >
          <ChevronLeft className="size-5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        </button>
      )}
      <MobileSearch />
      {pathname.startsWith("/p/") ? (
        <button
          type="button"
          aria-label={t("share")}
          onClick={() => share()}
          className={iconButton}
        >
          <Share2 className="size-5" strokeWidth={1.8} aria-hidden />
        </button>
      ) : (
        <Link href="/notifications" aria-label={t("notifications")} className={iconButton}>
          <Bell className="size-5" strokeWidth={1.8} aria-hidden />
        </Link>
      )}
      <Link href="/lists" aria-label={t("lists")} className={iconButton}>
        <Heart className="size-5" strokeWidth={1.8} aria-hidden />
      </Link>
    </header>
  );
}
