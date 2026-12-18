import { useTranslations } from "next-intl";
import { Logo } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { AccountSlot } from "./account-slot";
import { LanguageMenu } from "./language-menu";

// Desktop header (A v2 · Home): demo bar, then logo, language and account.
// Search, notifications, cart and the category row join it in phases 4 to 6.
export function Header() {
  const t = useTranslations("Header");
  return (
    <>
      <p className="bg-ink px-4 py-2 text-center text-[12.5px] text-surface">{t("demo")}</p>
      <header className="border-b border-line-card bg-surface">
        <div className="mx-auto flex max-w-320 flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 md:px-8">
          <Link href="/" aria-label={t("home")}>
            <Logo />
          </Link>
          <div className="ms-auto flex items-center gap-1">
            <LanguageMenu />
            <AccountSlot />
          </div>
        </div>
      </header>
    </>
  );
}
