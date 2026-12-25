import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** A section's title with its View all link at the end. */
export function SectionHead({
  title,
  note,
  href,
  link,
  small,
}: {
  title: string;
  note?: string;
  href: string;
  link: string;
  /** The size used inside a card. */
  small?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2
          className={cn(
            "font-extrabold tracking-[-0.02em] max-md:text-lg rtl:tracking-normal",
            small ? "text-lg" : "text-2xl",
          )}
        >
          {title}
        </h2>
        {note && <span className="text-[13px] text-text-label">{note}</span>}
      </div>
      <Link
        href={href}
        className="flex-none rounded-sm text-sm font-semibold text-brand-text hover:text-brand-deep max-md:text-[13.5px] max-md:font-bold"
      >
        {link}
      </Link>
    </div>
  );
}
