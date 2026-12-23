"use client";

import { Tabs as Base } from "@base-ui/react/tabs";
import { cn } from "@/lib/utils";

export const Tabs = Base.Root;
export const TabsPanel = Base.Panel;

// Desktop: page tabs with a 2 px red underline. Mobile: an ink pill behind the active tab.
// The indicator slides between tabs in 200 ms.
export function TabsList({ className, children, ...props }: Base.List.Props) {
  return (
    <Base.List
      className={cn(
        "relative z-0 flex gap-6 border-b border-line-card max-md:gap-1 max-md:rounded-lg max-md:border-0 max-md:bg-surface max-md:p-1",
        className,
      )}
      {...props}
    >
      {children}
      <Base.Indicator className="absolute bottom-0 left-0 -z-10 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) bg-brand transition-[translate,width] duration-(--duration-base) ease-out max-md:top-(--active-tab-top) max-md:h-(--active-tab-height) max-md:rounded-sm max-md:bg-ink" />
    </Base.List>
  );
}

export function Tab({ className, ...props }: Base.Tab.Props) {
  return (
    <Base.Tab
      className={cn(
        "flex h-12 cursor-pointer items-center gap-1.5 text-sm font-semibold whitespace-nowrap text-text-support transition-colors duration-(--duration-fast) ease-out hover:text-ink data-active:font-bold data-active:text-ink max-md:h-auto max-md:min-h-10 max-md:min-w-0 max-md:flex-1 max-md:justify-center max-md:px-3 max-md:py-1.5 max-md:text-center max-md:leading-tight max-md:whitespace-normal max-md:data-active:text-surface",
        className,
      )}
      {...props}
    />
  );
}
