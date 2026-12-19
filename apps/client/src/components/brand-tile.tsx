import { Link } from "@/i18n/navigation";

/** A brand's name set as a wordmark (M-Categories, Top brands). */
export function BrandTile({ brand }: { brand: { slug: string; name: string } }) {
  return (
    <Link
      href={`/b/${brand.slug}`}
      className="flex h-22 w-29.5 flex-none items-center justify-center rounded-[22px] bg-surface px-2 text-ink"
    >
      {/* The start padding balances the space tracking leaves after the last letter */}
      <span
        dir="ltr"
        className="truncate ps-[.14em] text-[15px] font-extrabold tracking-[.14em] uppercase"
      >
        {brand.name}
      </span>
    </Link>
  );
}
