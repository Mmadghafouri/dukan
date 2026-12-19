import { CalendarDays, MessageCircle, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatMonth, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { Store } from "./store-card";

/** The seller's own words, then how it ships, replies and takes returns. */
export function StoreAbout({ store, className }: { store: Store; className?: string }) {
  const t = useTranslations("Store");
  const locale = useLocale() as Locale;
  const { name, city, description, startedAt, trust, warrantyMonths } = store;
  const n = (value: number) => formatNumber(value, locale);

  const facts = [
    trust.handlingDays !== undefined && {
      Icon: Truck,
      title: city ? t("shipsFrom", { city }) : t("shipping"),
      text: t("within", {
        time: t("days", { count: trust.handlingDays, n: n(trust.handlingDays) }),
      }),
    },
    { Icon: RotateCcw, title: t("returns", { n: n(7) }), text: t("returnsText") },
    warrantyMonths > 0 && {
      Icon: ShieldCheck,
      title: t("warranty", { count: warrantyMonths, n: n(warrantyMonths) }),
      text: t("warrantyText"),
    },
    trust.replyHours !== undefined && {
      Icon: MessageCircle,
      title: t("replies", {
        time: t("hours", { count: trust.replyHours, n: n(trust.replyHours) }),
      }),
      text: t("repliesText"),
    },
    {
      Icon: CalendarDays,
      title: t("since", {
        date: formatMonth(startedAt, locale),
      }),
      text: `${n(trust.soldCount)} ${t("sales", { count: trust.soldCount })}`,
    },
  ].filter((fact) => !!fact);

  return (
    <section
      id="store-about"
      aria-labelledby="about-store"
      className={cn(
        "grid gap-3 md:gap-8 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:p-7 lg:grid-cols-[1fr_1.4fr] lg:gap-10",
        className,
      )}
    >
      <div className="flex flex-col gap-2 max-md:rounded-3xl max-md:bg-surface max-md:p-4 md:gap-3">
        <h2 id="about-store" className="text-base font-extrabold md:text-xl">
          {t("aboutName", { name })}
        </h2>
        <p className="text-[13.5px] leading-relaxed text-text-body md:text-sm">
          {description ?? t("noDescription")}
        </p>
      </div>
      <ul className="grid content-start max-md:rounded-3xl max-md:bg-surface max-md:px-4 max-md:py-1.5 md:grid-cols-2 md:gap-x-6 md:gap-y-5">
        {facts.map(({ Icon, title, text }) => (
          <li
            key={title}
            className="flex items-center gap-3 border-line-divider max-md:min-h-15 max-md:py-2 max-md:not-first:border-t"
          >
            <span className="flex size-10 flex-none items-center justify-center rounded-md bg-page">
              <Icon className="size-5" strokeWidth={1.8} aria-hidden />
            </span>
            <span className="min-w-0 text-[13.5px] leading-[1.4]">
              <b className="block">{title}</b>
              <span className="text-text-label">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
