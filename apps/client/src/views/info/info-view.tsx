import {
  BadgeCheck,
  CircleUser,
  Cookie,
  CreditCard,
  Database,
  MapPin,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Scale,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Crumbs } from "@/components/crumbs";
import { IconCards } from "@/components/icon-cards";

// The keys are also the anchors the footer links to, such as /help#returns
const PAGES = {
  help: {
    ordering: ShoppingBag,
    track: MapPin,
    shipping: Truck,
    returns: RotateCcw,
    wallet: Wallet,
    used: RefreshCw,
    selling: Store,
    contact: MessageCircle,
  },
  terms: {
    demo: BadgeCheck,
    account: CircleUser,
    orders: ShoppingBag,
    returns: RotateCcw,
    sellers: Store,
    conduct: Scale,
  },
  privacy: {
    collect: Database,
    cookies: Cookie,
    payments: CreditCard,
    sharing: Share2,
    security: ShieldCheck,
    deletion: Trash2,
  },
};

/** Help, Terms and Privacy, in the pattern of the About page (they have no frame of their own). */
export function InfoView({ page }: { page: keyof typeof PAGES }) {
  const t = useTranslations(`Info.${page}`);
  // The topics differ per page, so their keys cannot be checked by type
  const topic = t as (key: string) => string;

  return (
    <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-3 px-5 pt-1 md:gap-7 md:px-8 md:pt-5 md:pb-10">
      <Crumbs page={t("title")} />
      <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5 md:gap-3.5 md:rounded-[20px] md:border md:border-line-card md:p-10">
        <span className="text-[11.5px] font-extrabold tracking-[.08em] text-brand uppercase md:text-[12.5px] rtl:tracking-normal">
          {t("title")}
        </span>
        <h1 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.03em] md:text-[44px] md:leading-[1.15] rtl:leading-normal rtl:tracking-normal">
          {t("heading")}
        </h1>
        <p className="max-w-160 text-[13.5px] leading-relaxed text-text-body md:text-[15.5px]">
          {t("intro")}
        </p>
      </section>
      <IconCards
        className="md:grid-cols-2"
        items={Object.entries(PAGES[page]).map(([id, Icon]) => ({
          id,
          Icon,
          title: topic(`${id}.title`),
          text: topic(`${id}.text`),
        }))}
      />
    </main>
  );
}
