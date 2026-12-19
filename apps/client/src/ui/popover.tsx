"use client";

import { Popover as Base } from "@base-ui/react/popover";
import { cn } from "@/lib/utils";

// Shared look for every floating panel (popover, menu, select list): white, card line, the one
// float shadow; slides a few pixels and fades in 200 ms
export const floatingClass =
  "rounded-lg border border-line-card bg-surface shadow-float outline-none origin-(--transform-origin) transition-[opacity,translate] duration-(--duration-base) ease-out data-ending-style:-translate-y-1 data-ending-style:opacity-0 data-starting-style:-translate-y-1 data-starting-style:opacity-0";

export const Popover = Base.Root;
export const PopoverTrigger = Base.Trigger;
export const PopoverTitle = Base.Title;
export const PopoverClose = Base.Close;

// 16 px from the screen edges at most, so it fits at 320 px. `dim` darkens the page behind it.
export function PopoverContent({
  className,
  align = "end",
  sideOffset = 8,
  alignOffset,
  dim = false,
  ...props
}: Base.Popup.Props &
  Pick<Base.Positioner.Props, "align" | "sideOffset" | "alignOffset"> & { dim?: boolean }) {
  return (
    <Base.Portal>
      {dim && (
        <Base.Backdrop className="fixed inset-0 z-40 bg-ink/28 transition-opacity duration-(--duration-base) ease-out data-ending-style:opacity-0 data-starting-style:opacity-0" />
      )}
      <Base.Positioner
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        collisionPadding={16}
        className="z-50"
      >
        <Base.Popup
          className={cn(floatingClass, "w-80 max-w-[calc(100vw-2rem)] p-4", className)}
          {...props}
        />
      </Base.Positioner>
    </Base.Portal>
  );
}
