"use client";

import { Select as Base } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { fieldClass } from "@/ui/input";
import { floatingClass } from "@/ui/popover";

type Item = { value: string; label: string };

type SelectProps = Omit<Base.Root.Props<string>, "items" | "children"> & {
  items: Item[];
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  id?: string;
};

// A field-shaped trigger and a list in a floating panel; looks like Input, 46 / 52 px
export function Select({
  items,
  placeholder,
  className,
  "aria-label": ariaLabel,
  id,
  ...props
}: SelectProps) {
  return (
    <Base.Root items={items} {...props}>
      <Base.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          fieldClass,
          "flex h-11.5 cursor-pointer items-center justify-between gap-2 text-start data-popup-open:border-ink max-md:h-13",
          className,
        )}
      >
        <Base.Value
          placeholder={placeholder}
          className="truncate data-placeholder:text-text-label"
        />
        <Base.Icon className="flex text-text-label">
          <ChevronDown className="size-4.5" strokeWidth={1.8} aria-hidden />
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50">
          <Base.Popup
            className={cn(
              floatingClass,
              "max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto p-1.5",
            )}
          >
            <Base.List>
              {items.map((item) => (
                <Base.Item
                  key={item.value}
                  value={item.value}
                  className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-sm px-3 text-sm text-text-body outline-none select-none data-highlighted:bg-soft data-selected:font-semibold data-selected:text-ink max-md:h-11 max-md:text-[15px]"
                >
                  <Base.ItemText>{item.label}</Base.ItemText>
                  <Base.ItemIndicator className="flex text-brand">
                    <Check className="size-4" strokeWidth={2.4} aria-hidden />
                  </Base.ItemIndicator>
                </Base.Item>
              ))}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
