import { X } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "@/i18n/navigation";
import type { components } from "@/lib/api-types";
import { Price } from "./price";
import { keepLatinEnd } from "@/lib/utils";

/**
 * A product in a favorite list or the Recently viewed page (A v2 · Favorite lists, Recently
 * viewed; M-Lists, M-Recent): the picture with a remove button, an optional note line above the
 * name, the price and an optional action beside it.
 */
export function SavedCard({
  product: { slug, title, image, offer },
  badge,
  note,
  action,
  removeLabel,
  onRemove,
}: {
  product: components["schemas"]["ProductCard"];
  /** A pill on the picture, such as Price down $100. */
  badge?: React.ReactNode;
  note?: React.ReactNode;
  action?: React.ReactNode;
  removeLabel: string;
  onRemove?: () => void;
}) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="relative flex min-w-0 flex-col gap-2 rounded-lg border border-line-card bg-surface p-3 max-md:rounded-[20px] max-md:border-0 max-md:p-1.5"
    >
      <Link
        href={`/p/${slug}`}
        tabIndex={-1}
        aria-hidden
        className="relative aspect-4/5 overflow-hidden rounded-xl bg-page max-md:rounded-[14px]"
      >
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
          <img src={image} alt="" loading="lazy" className="size-full object-cover" />
        )}
        {badge && <span className="absolute start-2.5 bottom-2.5">{badge}</span>}
      </Link>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="absolute end-5 top-5 flex size-8 cursor-pointer items-center justify-center rounded-full bg-surface text-text-support shadow-sm transition-colors duration-(--duration-fast) hover:text-ink max-md:end-3 max-md:top-3"
        >
          <X className="size-4" strokeWidth={2} aria-hidden />
        </button>
      )}
      <div className="flex flex-col gap-1.5 max-md:gap-1 max-md:px-1.5 max-md:pb-1.5">
        {note && (
          <span className="flex items-center gap-1.5 text-xs text-text-label max-md:order-last max-md:text-[11.5px]">
            {note}
          </span>
        )}
        <Link
          href={`/p/${slug}`}
          className="line-clamp-2 min-h-[2lh] text-[13.5px] leading-[1.4] text-ink max-md:text-[13px]"
        >
          {keepLatinEnd(title)}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {offer && (
            <Price
              cents={offer.priceCents}
              className="text-lg font-bold tracking-[-0.01em] max-md:text-base"
            />
          )}
          {action}
        </div>
      </div>
    </motion.li>
  );
}
