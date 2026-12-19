import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** "Home / About" above a page's content, on large screens. */
export function Crumbs({ page }: { page: string }) {
  const t = useTranslations("Mobile");
  return (
    <p className="text-[13px] text-text-label max-md:hidden">
      <Link href="/" className="hover:text-brand">
        {t("home")}
      </Link>
      {" / "}
      <b className="text-ink">{page}</b>
    </p>
  );
}
