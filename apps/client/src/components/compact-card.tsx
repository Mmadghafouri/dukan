import { Link } from "@/i18n/navigation";
import { Price } from "./price";
import { keepLatinEnd } from "@/lib/utils";

/** The small card of the Recently viewed strip (A v2 · Home). */
export function CompactCard({
  product: { slug, title, image, priceCents },
}: {
  product: { slug: string; title: string; image?: string; priceCents?: number };
}) {
  return (
    <Link
      href={`/p/${slug}`}
      className="flex min-w-0 items-center gap-2.5 rounded-lg border border-line-card bg-surface p-2 text-ink transition-colors duration-(--duration-fast) hover:border-brand/30 max-md:border-0"
    >
      <span className="size-14 flex-none overflow-hidden rounded-sm bg-page">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
          <img src={image} alt="" loading="lazy" className="size-full object-cover" />
        )}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-[12.5px] leading-[1.3]">{keepLatinEnd(title)}</span>
        {priceCents !== undefined && (
          <Price cents={priceCents} className="text-[13.5px] font-bold" />
        )}
      </span>
    </Link>
  );
}
