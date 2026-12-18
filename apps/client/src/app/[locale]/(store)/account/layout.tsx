import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { RequireAuth } from "@/modules/auth/require-auth";
import { AccountMenu } from "@/widgets/account-menu/account-menu";

export default function Layout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Mobile");
  return (
    <RequireAuth>
      <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-5 px-8 pt-5 pb-16 max-md:px-5 max-md:pt-2 max-md:pb-8">
        {/* shortcut: every page reads "Home / Account"; add the page's name with the first inner page (3.21) */}
        <p className="text-[13px] text-text-label max-md:hidden">
          <Link href="/">{t("home")}</Link> / <b className="text-ink">{t("account")}</b>
        </p>
        <div className="flex items-start gap-6 max-md:flex-col max-md:items-stretch">
          <AccountMenu />
          <section className="flex min-w-0 flex-1 flex-col gap-5">{children}</section>
        </div>
      </main>
    </RequireAuth>
  );
}
