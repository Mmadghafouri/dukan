"use client";

import { cn } from "@/lib/utils";

/** The chip's look, for links that are chips. */
export const chipClass =
  "inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line-control bg-surface px-3 text-[13px] whitespace-nowrap text-text-body transition-colors duration-(--duration-fast) ease-out hover:border-text-label max-md:h-9 max-md:px-3.5 max-md:font-semibold";

// Filter chip: a toggle button, ink when on, with an optional count. 34 px desktop, 36 px mobile.
export function Chip({
  pressed,
  count,
  className,
  children,
  ...props
}: { pressed: boolean; count?: React.ReactNode } & Omit<
  React.ComponentProps<"button">,
  "aria-pressed"
>) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        chipClass,
        "aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-surface",
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined && (
        <span className={cn("tabular-nums", pressed ? "text-surface/70" : "text-text-label")}>
          {count}
        </span>
      )}
    </button>
  );
}
