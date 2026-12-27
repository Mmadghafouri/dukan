import { RefreshCw, Sparkles, Trophy, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { PRESETS } from "@/modules/catalog/presets";
import { AddressChip } from "./address-chip";
import { CategoryMenu } from "./category-menu";
import { NavLink } from "./nav-link";

const categories = [
  ["phones", "/c/phones"],
  ["laptops", "/c/laptops"],
] as const;

// The same icons as each list's page banner
const icons = {
  deals: <Zap className="size-3.5 fill-current" aria-hidden />,
  best: <Trophy className="size-3.5" strokeWidth={2} aria-hidden />,
  used: <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden />,
  new: <Sparkles className="size-3.5" strokeWidth={2} aria-hidden />,
} satisfies Record<keyof typeof PRESETS, React.ReactNode>;

const divider = <span aria-hidden className="h-4 w-px bg-line-control" />;

// The header's second row (A v3 · Deals): All categories, the four lists, two categories, then
// Sell on Dukan and the delivery address
export function CategoryNav() {
  const t = useTranslations("Categories");
  const tp = useTranslations("Presets");
  return (
    <nav
      aria-label={tp("label")}
      className="mx-auto flex max-w-320 flex-wrap items-center gap-x-5.5 gap-y-1 px-4 pb-3 text-[13.5px] font-medium text-text-body md:px-8"
    >
      <CategoryMenu />
      <span aria-hidden className="-ms-3.5 h-4 w-px bg-line-control" />
      {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((preset) => (
        <NavLink key={preset} href={PRESETS[preset].path}>
          {icons[preset]}
          {tp(preset)}
        </NavLink>
      ))}
      {divider}
      {categories.map(([key, href]) => (
        <NavLink key={key} href={href}>
          {t(key)}
        </NavLink>
      ))}
      <div className="ms-auto flex items-center gap-x-5.5">
        <NavLink href="/account/requests?sell=true">{tp("sell")}</NavLink>
        <AddressChip />
      </div>
    </nav>
  );
}
