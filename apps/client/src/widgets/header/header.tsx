import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { SearchBox } from "@/widgets/search/search-box";
import { AccountSlot } from "./account-slot";
import { CategoryNav } from "./category-nav";
import { LanguageMenu } from "./language-menu";
import { MiniCart } from "./mini-cart";
import { NotificationsMenu } from "./notifications-menu";
import { StickyBar } from "./sticky-bar";

// Desktop header (A v2 · Home): demo bar, then logo, search, language and account, then the
// category row, with the bell and its dropdown, and the cart and its mini-cart at the end. The
// main row sticks while the page scrolls; the demo bar and the category row scroll away. Its
// parts are siblings in the page (the layout's wrapper is display: contents), so the row can
// stick for the whole page rather than only inside the header.
export function Header() {
  const t = useTranslations("Header");
  return (
    <>
      <p className="bg-ink px-4 py-2 text-center text-[12.5px] text-surface">{t("demo")}</p>
      <StickyBar>
        <div className="mx-auto flex max-w-320 flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 md:px-8">
          <Link href="/" aria-label={t("home")}>
            <Logo />
          </Link>
          <SearchBox />
          <div className="flex items-center gap-1">
            <Suspense>
              <LanguageMenu />
            </Suspense>
            <NotificationsMenu />
            <AccountSlot />
            <MiniCart />
          </div>
        </div>
      </StickyBar>
      {/* Above the dimmed page (z-40) while the categories menu is open */}
      <div className="relative z-50 border-b border-line-card bg-surface">
        <CategoryNav />
      </div>
    </>
  );
}
