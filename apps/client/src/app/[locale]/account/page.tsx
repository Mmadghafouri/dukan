import { useTranslations } from "next-intl";

// shortcut: placeholder so the guard has a page to protect; the account panel comes in 3.20
export default function AccountPage() {
  const t = useTranslations("Mobile");
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <h1 className="text-3xl font-extrabold tracking-tight">{t("account")}</h1>
    </main>
  );
}
