"use client";

import { Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/i18n/format";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { buttonVariants } from "@/ui/button";
import { MAX_COMPARE } from "./compare-list";
import { useCompare } from "./use-compare";

/**
 * The tray that keeps the picked products while the shopper browses (A · Adding products): over
 * the page's foot on desktop, above the dock on phones. Hidden on the compare page itself.
 */
export function CompareTray() {
  const t = useTranslations("Compare");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const { items, remove, clear } = useCompare();
  const n = (x: number) => formatNumber(x, locale);
  const shown = items.length > 0 && pathname !== "/compare";

  return (
    <AnimatePresence>
      {shown && (
        <motion.aside
          aria-label={t("tray")}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="fixed inset-x-3 bottom-23 z-40 flex items-center gap-3 rounded-[20px] bg-surface p-3 shadow-float md:inset-x-0 md:bottom-7 md:mx-auto md:w-[min(760px,calc(100%-48px))] md:gap-3.5 md:px-4"
        >
          <ul className="flex flex-none gap-2.5 md:gap-3">
            {items.map((item) => (
              <motion.li key={item.slug} layout className="relative">
                <span className="flex size-11 items-center justify-center rounded-[12px] bg-page md:size-13">
                  {item.image && (
                    // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs, as on the product card
                    <img src={item.image} alt="" className="size-4/5 object-contain" />
                  )}
                </span>
                <button
                  type="button"
                  aria-label={t("remove", { name: item.title })}
                  onClick={() => remove(item.slug)}
                  className="absolute -end-1.5 -top-1.5 flex size-5.5 cursor-pointer items-center justify-center rounded-full bg-ink text-surface"
                >
                  <X className="size-3" strokeWidth={2.6} aria-hidden />
                </button>
              </motion.li>
            ))}
            {Array.from({ length: MAX_COMPARE - items.length }, (_, i) => (
              <li
                key={i}
                aria-hidden
                className="flex size-13 items-center justify-center rounded-[12px] border-[1.5px] border-dashed border-line-strong text-text-label max-md:hidden"
              >
                <Plus className="size-4.5" strokeWidth={1.8} />
              </li>
            ))}
          </ul>
          <div className="min-w-0 flex-1 max-md:hidden">
            <b className="block text-[15px]">
              {t("trayCount", { n: n(items.length), max: n(MAX_COMPARE) })}
            </b>
            <span className="text-[12.5px] text-text-label">
              {items.length < MAX_COMPARE ? t("trayHint") : t("trayFull")}
            </span>
          </div>
          <span className="flex-1 md:hidden" />
          <button
            type="button"
            onClick={clear}
            className="h-11 cursor-pointer px-3 text-sm font-semibold text-text-body max-md:hidden"
          >
            {t("clear")}
          </button>
          <Link href="/compare" className={buttonVariants({ size: "44", className: "flex-none" })}>
            {t("compareN", { n: n(items.length) })}
          </Link>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
