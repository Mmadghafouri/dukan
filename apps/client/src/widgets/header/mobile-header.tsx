"use client";

import { Bell, ChevronLeft, Heart, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/logo";
import { Link, usePathname, useRouter } from "@/i18n/navigation";

// Tab roots show the logo instead of Back (PRD, Mobile). Home gets its own header in phase 4.
const roots = ["/", "/categories", "/account"];

const iconButton =
  "relative flex size-11 flex-none items-center justify-center rounded-full bg-surface text-ink";

// Mobile sticky header shared by every page (M-Products, M-Account): Back or the logo,
// the search pill, then bell and heart.
export function MobileHeader() {
  const t = useTranslations("Mobile");
  const pathname = usePathname();
  const router = useRouter();
  const isRoot = roots.includes(pathname);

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
      <Link
        href="/search"
        className="flex h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-lg bg-surface px-3.5 text-[13.5px] whitespace-nowrap text-text-label"
      >
        <Search className="size-4.5 flex-none text-ink" strokeWidth={1.8} aria-hidden />
        <span className="truncate">{t("search")}</span>
      </Link>
      <Link href="/notifications" aria-label={t("notifications")} className={iconButton}>
        <Bell className="size-5" strokeWidth={1.8} aria-hidden />
      </Link>
      <Link href="/lists" aria-label={t("lists")} className={iconButton}>
        <Heart className="size-5" strokeWidth={1.8} aria-hidden />
      </Link>
    </header>
  );
}
