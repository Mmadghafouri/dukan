import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Points with an icon: a grid of cards on desktop, one divided card on mobile (A2 and M-About). */
export function IconCards({
  items,
  className,
}: {
  items: { id: string; Icon: LucideIcon; title: string; text: string }[];
  /** The desktop columns. */
  className: string;
}) {
  return (
    <ul
      className={cn(
        "grid max-md:rounded-3xl max-md:bg-surface max-md:px-4 max-md:py-1 md:gap-4",
        className,
      )}
    >
      {items.map(({ id, Icon, title, text }) => (
        <li
          key={id}
          id={id}
          // Below the sticky mobile header when a link opens the page here
          className="flex scroll-mt-20 gap-3 border-line-divider py-3 not-first:border-t md:scroll-mt-5 md:flex-col md:gap-2.5 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:p-5.5 md:not-first:border"
        >
          <span className="flex size-10 flex-none items-center justify-center rounded-md bg-page md:size-11 md:rounded-lg">
            <Icon className="size-5" strokeWidth={1.8} aria-hidden />
          </span>
          <div className="min-w-0 md:flex md:flex-col md:gap-2.5">
            <h3 className="text-sm leading-5 font-bold md:text-base">{title}</h3>
            <p className="text-[13px] leading-[1.5] text-text-support md:text-[13.5px] md:leading-[1.6]">
              {text}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
