"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, RefreshCw, Sparkles, Trophy, Zap } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useEffect, useState } from "react";
import { gradeTint } from "@/components/product-card";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { GRADES } from "@/modules/catalog/presets";
import { type ProductsPage, useFeaturedCodes } from "@/modules/catalog/use-catalog";
import type { ListFilters } from "@/modules/catalog/use-list-filters";
import { useCountdown, useHome } from "@/modules/home/use-home";
import { notify } from "@/ui/toaster";

const band =
  "flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[14px] px-4 py-3 lg:min-h-14 max-lg:gap-2.5 max-lg:rounded-2xl max-lg:px-3 max-lg:py-2.5";
// A tile on desktop, the bare icon on mobile (M3 frames)
const tile =
  "flex flex-none items-center justify-center lg:size-8 lg:rounded-[10px] [&>svg]:size-4.5";
const pill = "rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap";

/** The slim band over a header-link list (A v3 frames): what the list is, from the API. */
export function PresetBanner({ list, data }: { list: ListFilters; data?: ProductsPage }) {
  const t = useTranslations("Preset");
  const tp = useTranslations("Product");
  const locale = useLocale() as Locale;
  const { preset } = list.fixed;

  if (preset === "deals") return <DealsBanner />;
  if (preset === "best") {
    return (
      <div className={cn(band, "bg-ink text-surface")}>
        <span className={cn(tile, "lg:bg-surface/10")}>
          <Trophy strokeWidth={2} aria-hidden />
        </span>
        <p className="flex-1 text-sm max-lg:text-[12.5px] max-lg:leading-[17px]">
          <b>{t(list.state.soldWithin === 30 ? "rankedMonth" : "rankedWeek")}</b>{" "}
          <span className="max-lg:hidden">{t("rankedNote")}</span>
        </p>
      </div>
    );
  }
  if (preset === "used") {
    return (
      <div className={cn(band, "bg-amber-tint")}>
        <span className={cn(tile, "lg:bg-amber")}>
          <RefreshCw strokeWidth={2} aria-hidden />
        </span>
        <p className="flex-1 text-sm text-amber-text max-lg:text-[12.5px] max-lg:leading-[17px]">
          {t("usedNote")}
        </p>
        <span className="flex gap-1.5 max-lg:hidden">
          {GRADES.map((grade) => (
            <span key={grade} className={cn(pill, gradeTint[grade])}>
              {tp(`grades.${grade}`)}
            </span>
          ))}
        </span>
      </div>
    );
  }
  if (preset === "new") {
    const today = data?.filters.addedWithin.find(({ value }) => value === "1")?.count;
    const days = list.state.addedWithin ?? 30;
    return (
      <div className={cn(band, "bg-surface lg:border lg:border-line-card")}>
        <span className={cn(tile, "lg:bg-ink lg:text-surface")}>
          <Sparkles strokeWidth={2} aria-hidden />
        </span>
        <p className="flex-1 text-sm text-text-body max-lg:text-[12.5px] max-lg:leading-[17px]">
          {t(`newNote${days}`)}
        </p>
        {today !== undefined && today > 0 && (
          <span className={cn(pill, "bg-ink text-surface tabular-nums")}>
            {t("addedTodayCount", { n: formatNumber(today, locale) })}
          </span>
        )}
      </div>
    );
  }
  return null;
}

/** The flash deals' countdown, then the codes to copy for checkout (codes on desktop only). */
function DealsBanner() {
  const t = useTranslations("Preset");
  const endsAt = useHome().data?.flashDeals?.endsAt;
  const codes = useFeaturedCodes().data ?? [];
  const [over, setOver] = useState(false);
  const [copied, setCopied] = useState<string>();
  const timed = endsAt && !over;

  // Copied goes back to the code after a moment
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      notify.success(t("codeCopied", { code }));
    } catch {
      notify.error(t("codeNotCopied"));
    }
  };

  if (!timed && !codes.length) return null;
  return (
    <div className={cn(band, "bg-brand text-surface", !timed && "max-lg:hidden")}>
      {timed && (
        <>
          <span className={cn(tile, "lg:bg-surface lg:text-brand")}>
            <Zap className="fill-current" strokeWidth={0} aria-hidden />
          </span>
          <b className="text-sm max-lg:flex-1 max-lg:text-[13px]">{t("flashEnds")}</b>
          <Countdown endsAt={endsAt} label={t("flashEnds")} onOver={() => setOver(true)} />
        </>
      )}
      {codes.length > 0 && (
        <div className="ms-auto flex flex-wrap items-center gap-2 max-lg:hidden">
          <span className="text-[13px] font-semibold">{t("codesFor")}</span>
          {codes.map(({ code }) => (
            <button
              key={code}
              type="button"
              aria-label={t("copyCode", { code })}
              onClick={() => copy(code)}
              dir="ltr"
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-dashed border-surface bg-surface/15 px-2.5 text-[12.5px] font-extrabold tracking-[.05em] transition-colors duration-(--duration-fast) hover:bg-surface/25"
            >
              {copied === code && <Check className="size-3.5" strokeWidth={2.5} aria-hidden />}
              {copied === code ? t("copied") : code}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Ticks every second, as on Home; gone once the deals end. */
function Countdown({
  endsAt,
  label,
  onOver,
}: {
  endsAt: string;
  label: string;
  onOver: () => void;
}) {
  const client = useQueryClient();
  const { over, days, parts, text } = useCountdown(endsAt);
  useEffect(() => {
    if (!over) return;
    onOver();
    // The server leaves the deals out once they have ended
    void client.invalidateQueries({ queryKey: ["home"] });
  }, [over, onOver, client]);

  return (
    <div
      role="timer"
      aria-label={`${label} ${text}`}
      dir={days ? undefined : "ltr"}
      className="flex items-center gap-1 text-sm font-extrabold tabular-nums max-lg:gap-0.75 max-lg:text-[13px]"
    >
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && !days && <span aria-hidden>:</span>}
          <span
            aria-hidden
            className="rounded-[8px] bg-surface px-2 py-1.25 text-brand max-lg:px-1.75 max-lg:py-1"
          >
            {part}
          </span>
        </Fragment>
      ))}
    </div>
  );
}
