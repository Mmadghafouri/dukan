import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { SearchBox } from "@/widgets/search/search-box";
import { AccountSlot } from "./account-slot";
import { CategoryNav } from "./category-nav";
import { LanguageMenu } from "./language-menu";
import { MiniCart } from "./mini-cart";

// Desktop header (A v2 · Home): demo bar, then logo, search, language and account, then the
// category row, with the cart and its mini-cart at the end. Notifications and the delivery
// address join it in phases 5 and 6.
export function Header() {
  const t = useTranslations("Header");
  return (
    // Above the dimmed page (z-40) while the categories menu is open
    <div className="relative z-50">
      <p className="bg-ink px-4 py-2 text-center text-[12.5px] text-surface">{t("demo")}</p>
      <header className="border-b border-line-card bg-surface">
        <div className="mx-auto flex max-w-320 flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 md:px-8">
          <Link href="/" aria-label={t("home")}>
            <Logo />
          </Link>
          <SearchBox />
          <div className="flex items-center gap-1">
            <Suspense>
              <LanguageMenu />
            </Suspense>
            <AccountSlot />
            <MiniCart />
          </div>
        </div>
        <CategoryNav />
      </header>
    </div>
  );
}
