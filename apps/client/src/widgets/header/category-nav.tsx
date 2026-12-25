import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { AddressChip } from "./address-chip";
import { CategoryMenu } from "./category-menu";

const links = [
  ["phones", "/c/phones"],
  ["laptops", "/c/laptops"],
  ["audio", "/c/audio"],
  ["home", "/c/home-and-kitchen"],
  ["fashion", "/c/fashion"],
  ["beauty", "/c/beauty"],
] as const;

// The header's second row (A v2 · Home): All categories, the category links and Used deals
export function CategoryNav() {
  const t = useTranslations("Categories");
  return (
    <nav
      aria-label={t("all")}
      className="mx-auto flex max-w-320 flex-wrap items-center gap-x-5.5 gap-y-1 px-4 pb-3 text-[13.5px] font-medium text-text-body md:px-8"
    >
      <CategoryMenu />
      <span aria-hidden className="-ms-3.5 h-4 w-px bg-line-control" />
      {links.map(([key, href]) => (
        <Link
          key={key}
          href={href}
          className="rounded-sm transition-colors duration-(--duration-fast) hover:text-brand"
        >
          {t(key)}
        </Link>
      ))}
      <Link
        href="/search?condition=used"
        className="rounded-sm font-semibold text-brand-text transition-colors duration-(--duration-fast) hover:text-brand-deep"
      >
        {t("used")}
      </Link>
      <AddressChip />
    </nav>
  );
}
