"use client";

import { Menu as Base } from "@base-ui/react/menu";
import { cn } from "@/lib/utils";
import { floatingClass } from "@/ui/popover";

export const Menu = Base.Root;
export const MenuTrigger = Base.Trigger;

// Dropdown menu in a floating panel; keeps 16 px from the screen edges
export function MenuContent({
  className,
  align = "end",
  ...props
}: Base.Popup.Props & Pick<Base.Positioner.Props, "align">) {
  return (
    <Base.Portal>
      <Base.Positioner align={align} sideOffset={8} collisionPadding={16} className="z-50">
        <Base.Popup
          className={cn(floatingClass, "max-w-[calc(100vw-2rem)] min-w-48 p-1.5", className)}
          {...props}
        />
      </Base.Positioner>
    </Base.Portal>
  );
}

export function MenuItem({ className, ...props }: Base.Item.Props) {
  return (
    <Base.Item
      className={cn(
        "flex h-10 cursor-pointer items-center gap-3 rounded-sm px-3 text-sm text-text-body outline-none select-none data-highlighted:bg-soft data-highlighted:text-ink max-md:h-11 max-md:text-[15px]",
        className,
      )}
      {...props}
    />
  );
}
