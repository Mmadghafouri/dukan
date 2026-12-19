import { useTranslations } from "next-intl";
import { Fragment } from "react";
import { Link } from "@/i18n/navigation";

/** "Home / About", with the pages of `path` between, above a page's content, on large screens. */
export function Crumbs({
  page,
  path = [],
}: {
  page: string;
  path?: { href: string; name: string }[];
}) {
  const t = useTranslations("Mobile");
  return (
    <p className="text-[13px] text-text-label max-md:hidden">
      <Link href="/" className="hover:text-brand">
        {t("home")}
      </Link>
      {" / "}
      {path.map(({ href, name }) => (
        <Fragment key={href}>
          <Link href={href} className="hover:text-brand">
            {name}
          </Link>
          {" / "}
        </Fragment>
      ))}
      <b className="text-ink">{page}</b>
    </p>
  );
}
