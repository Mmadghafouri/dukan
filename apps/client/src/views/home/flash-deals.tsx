"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef } from "react";
import { ProductCard } from "@/components/product-card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useCountdown, type HomeContent } from "@/modules/home/use-home";

const arrow =
  "flex size-8.5 cursor-pointer items-center justify-center rounded-full transition-colors duration-(--duration-fast)";

// The red band (A v2 · Home, M-Home): six deals side by side, a swipe row where they do not fit.
// shortcut: no "share sold" bar; add it when the API has the units set aside for a deal.
export function FlashDeals({ deals }: { deals: NonNullable<HomeContent["flashDeals"]> }) {
  const t = useTranslations("Home");
  const client = useQueryClient();
  const row = useRef<HTMLUListElement>(null);
  const { over, days, parts, text } = useCountdown(deals.endsAt);

  // The server leaves the deals out once they have ended
  useEffect(() => {
    if (over) void client.invalidateQueries({ queryKey: ["home"] });
  }, [over, client]);

  const slide = (way: 1 | -1) => {
    const list = row.current;
    if (!list) return;
    const rtl = getComputedStyle(list).direction === "rtl" ? -1 : 1;
    list.scrollBy({ left: way * rtl * list.clientWidth * 0.8, behavior: "smooth" });
  };

  if (over || !deals.products.length) return null;
  return (
    <section
      aria-labelledby="flash-deals"
      className="flex flex-col gap-3.5 rounded-3xl bg-brand py-4 text-surface md:gap-4 md:rounded-[20px] md:py-5"
    >
      <div className="flex flex-wrap items-center gap-2 px-4 md:gap-x-3 md:px-5">
        <span className="flex items-center justify-center md:size-10 md:rounded-md md:bg-surface md:text-brand">
          <Zap className="size-4.5 fill-current md:size-5.5" strokeWidth={0} aria-hidden />
        </span>
        <h2
          id="flash-deals"
          className="text-[17px] font-extrabold tracking-[-0.02em] md:text-[22px] rtl:tracking-normal"
        >
          {t("flash")}
        </h2>
        <div
          role="timer"
          aria-label={`${t("endsIn")} ${text}`}
          dir={days ? undefined : "ltr"}
          className="flex items-center gap-1 text-[13px] font-extrabold tabular-nums max-md:ms-auto md:text-sm"
        >
          {parts.map((part, i) => (
            <Fragment key={i}>
              {i > 0 && !days && <span aria-hidden>:</span>}
              <span
                aria-hidden
                className="flex h-7 min-w-7.5 items-center justify-center rounded-[8px] bg-surface px-1.5 text-brand"
              >
                {part}
              </span>
            </Fragment>
          ))}
        </div>
        <Link
          href="/search?discount=true"
          className="ms-auto rounded-sm text-sm font-semibold max-md:hidden"
        >
          {t("viewAll")}
        </Link>
        {/* Nothing to slide to while all six fit */}
        <div
          className={cn("flex gap-1.5 max-md:hidden", deals.products.length <= 6 && "xl:hidden")}
        >
          <button
            type="button"
            aria-label={t("previous")}
            onClick={() => slide(-1)}
            className={cn(arrow, "border border-surface/50 hover:border-surface")}
          >
            <ChevronLeft className="size-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("next")}
            onClick={() => slide(1)}
            className={cn(arrow, "bg-surface text-brand")}
          >
            <ChevronRight className="size-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
          </button>
        </div>
      </div>
      {/* Mobile: the row runs past the band to the edges of the screen */}
      <ul
        ref={row}
        className="flex snap-x snap-mandatory [scrollbar-width:none] gap-2.5 overflow-x-auto py-1 max-md:-mx-5 max-md:scroll-ps-9 max-md:px-9 md:scroll-ps-5 md:gap-3 md:px-5"
      >
        {deals.products.map((product) => (
          <li
            key={product.slug}
            className="flex w-34 flex-none snap-start md:w-46 xl:w-[calc((100%-3.75rem)/6)]"
          >
            <ProductCard product={product} kind="deal" className="w-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
