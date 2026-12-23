"use client";

import { useTranslations } from "next-intl";
import { CompactCard } from "@/components/compact-card";
import { Price } from "@/components/price";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useForgetVisits, useVisits } from "@/modules/visits/use-visits";

/**
 * The Recently viewed strip (A v2 · Home, A v2 · Product page, M-Product): six compact cards on
 * desktop, a swipe row of small cards on mobile. Hidden while there is nothing to show; M-Home has
 * no strip, so Home passes `desktopOnly`.
 */
export function RecentStrip({ except, desktopOnly }: { except?: string; desktopOnly?: boolean }) {
  const t = useTranslations("Recent");
  const { data } = useVisits();
  const forget = useForgetVisits();
  const visits = (data ?? []).filter((v) => v.product.slug !== except).slice(0, 12);
  if (!visits.length) return null;

  return (
    <section
      aria-labelledby="recent-strip"
      className={cn("flex flex-col gap-3.5 max-md:gap-2.5", desktopOnly && "max-md:hidden")}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="recent-strip"
          className="text-xl font-extrabold tracking-[-0.02em] max-md:text-lg rtl:tracking-normal"
        >
          {t("title")}
        </h2>
        <button
          type="button"
          onClick={() => forget.mutate(undefined)}
          className="cursor-pointer rounded-sm text-[13px] text-text-label hover:text-ink max-md:font-bold max-md:text-brand"
        >
          <span className="max-md:hidden">{t("clearHistory")}</span>
          <span className="md:hidden">{t("clear")}</span>
        </button>
      </div>
      <ul className="grid grid-cols-2 gap-3 max-md:hidden lg:grid-cols-4 xl:grid-cols-6">
        {visits.slice(0, 6).map(({ product: { offer, ...p } }) => (
          <li key={p.slug} className="grid">
            <CompactCard product={{ ...p, priceCents: offer?.priceCents }} />
          </li>
        ))}
      </ul>
      <ul className="-mx-5 flex snap-x scroll-ps-5 [scrollbar-width:none] gap-2.5 overflow-x-auto px-5 md:hidden">
        {visits.map(({ product: { slug, title, image, offer } }) => (
          <li key={slug} className="w-32 flex-none snap-start">
            <Link
              href={`/p/${slug}`}
              className="flex flex-col gap-1.5 rounded-[20px] bg-surface p-1.5 text-ink"
            >
              <span className="h-26 overflow-hidden rounded-[14px] bg-page">
                {image && (
                  // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
                  <img src={image} alt="" loading="lazy" className="size-full object-cover" />
                )}
              </span>
              <span className="line-clamp-2 min-h-8 px-1 text-xs leading-4">{title}</span>
              {offer && (
                <Price cents={offer.priceCents} className="px-1 pb-1 text-[13.5px] font-bold" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
