"use client";

import { Share2, ZoomIn, ZoomOut } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState, ViewTransition, type MouseEvent } from "react";
import { Count } from "@/components/count";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { useShare } from "@/lib/use-share";
import { SaveToList } from "@/modules/lists/save-to-list";
import { cn } from "@/lib/utils";

/** The large picture, which zooms where it is pressed, and the row of small ones. */
export function Gallery({
  slug,
  title,
  photos,
  shown,
  onShow,
  off,
  seller,
  transitionName,
  className,
}: {
  /** The product's, for its heart. */
  slug: string;
  title: string;
  photos: string[];
  shown?: string;
  onShow: (photo: string) => void;
  /** The discount as a negative share, for example -0.1. */
  off: number;
  /** Whose photos these are, for a used offer. */
  seller?: string;
  /** Of the card this page was opened from: its picture moves here. */
  transitionName?: string;
  className?: string;
}) {
  const t = useTranslations("ProductPage");
  const tm = useTranslations("Mobile");
  const locale = useLocale() as Locale;
  const share = useShare();
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const n = (value: number) => formatNumber(value, locale);
  const Zoom = zoomed ? ZoomOut : ZoomIn;

  function aim(e: MouseEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const part = (at: number, size: number) => `${(at / size) * 100}%`;
    setOrigin(`${part(e.clientX - box.left, box.width)} ${part(e.clientY - box.top, box.height)}`);
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-2.5 md:flex-row-reverse md:gap-3", className)}>
      <div className="h-85 rounded-3xl bg-surface p-1.5 md:h-auto md:min-h-95 md:min-w-0 md:flex-1 md:rounded-[20px] md:border md:border-line-card md:bg-page md:p-0">
        <div className="relative size-full overflow-hidden rounded-xl bg-page md:rounded-[19px]">
          {shown && (
            <ViewTransition name={transitionName} share="morph" default="none">
              <button
                type="button"
                aria-label={zoomed ? t("zoomOut") : t("zoomIn")}
                onClick={(e) => {
                  // A key press has no place to zoom to
                  if (e.detail) aim(e);
                  else setOrigin("50% 50%");
                  setZoomed(!zoomed);
                }}
                onMouseMove={(e) => zoomed && aim(e)}
                className={cn("absolute inset-0", zoomed ? "cursor-zoom-out" : "cursor-zoom-in")}
              >
                <AnimatePresence initial={false}>
                  <motion.img
                    key={shown}
                    src={shown}
                    alt={title}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    style={{ transformOrigin: origin }}
                    className={cn(
                      "size-full object-contain transition-[scale] duration-200 ease-out",
                      zoomed && "scale-200",
                    )}
                  />
                </AnimatePresence>
              </button>
            </ViewTransition>
          )}
          {seller ? (
            <span className="pointer-events-none absolute start-3 top-3 max-w-[70%] truncate rounded-full bg-amber-tint px-2.25 py-1 text-[11.5px] font-bold text-amber-text md:start-4 md:top-4">
              {t("sellerPhotos", { name: seller })}
            </span>
          ) : (
            off < 0 && (
              <span className="pointer-events-none absolute start-3 top-3 rounded-[8px] bg-surface px-2 py-1 text-[11.5px] font-extrabold text-brand tabular-nums md:start-4 md:top-4 md:rounded-full md:bg-brand md:text-surface">
                <bdi dir="ltr">
                  <Count value={off} options={{ style: "percent" }} />
                </bdi>
              </span>
            )
          )}
          <div className="absolute end-3 top-3 flex gap-2 max-md:hidden">
            <SaveToList slug={slug} look="gallery" />
            <button
              type="button"
              aria-label={tm("share")}
              onClick={() => share(title)}
              className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-surface"
            >
              <Share2 className="size-4.5" strokeWidth={2} aria-hidden />
            </button>
          </div>
          {shown && (
            <span
              aria-hidden
              className="pointer-events-none absolute start-4 bottom-4 flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold max-md:hidden"
            >
              <Zoom className="size-3.5" strokeWidth={2} />
              {zoomed ? t("zoomOut") : t("zoomIn")}
            </span>
          )}
          {shown && photos.length > 1 && (
            <span className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center md:hidden">
              <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold tabular-nums">
                {t("photoOf", { n: n(photos.indexOf(shown) + 1), total: n(photos.length) })}
              </span>
            </span>
          )}
        </div>
      </div>
      {/* Kept on desktop for one photo too, so the large picture is the same size for New and Used */}
      {photos.length > 0 && (
        <div
          role="group"
          aria-label={t("photos")}
          className={cn(
            photos.length === 1 && "max-md:hidden",
            "-mx-5 flex snap-x scroll-ps-5 [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-1 md:mx-0 md:flex-none md:flex-col md:gap-2.5 md:overflow-visible md:p-0",
          )}
        >
          {photos.map((photo, i) => (
            <button
              key={photo}
              type="button"
              aria-label={t("photo", { n: n(i + 1) })}
              aria-pressed={photo === shown}
              onClick={() => onShow(photo)}
              className="size-15 flex-none cursor-pointer snap-start overflow-hidden rounded-[16px] bg-surface p-1 transition-shadow duration-(--duration-fast) aria-pressed:shadow-[inset_0_0_0_2px_var(--color-ink)] md:size-16 md:rounded-md md:bg-page md:p-0.5 md:shadow-[inset_0_0_0_1px_var(--color-line-control)] md:aria-pressed:shadow-[inset_0_0_0_2px_var(--color-brand)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first */}
              <img src={photo} alt="" className="size-full rounded-md bg-page object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
