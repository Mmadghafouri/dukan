"use client";

import { Checkbox as Base } from "@base-ui/react/checkbox";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// Red accent when ticked; the tick scales in over 150 ms
export function Checkbox({ className, ...props }: Base.Root.Props) {
  return (
    <Base.Root
      className={cn(
        "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border-2 border-line-strong bg-surface text-surface transition-colors duration-(--duration-fast) ease-out data-checked:border-brand data-checked:bg-brand max-md:size-5.5 max-md:rounded-[7px]",
        className,
      )}
      {...props}
    >
      <Base.Indicator className="flex transition-transform duration-(--duration-fast) ease-out data-ending-style:scale-50 data-starting-style:scale-50">
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </Base.Indicator>
    </Base.Root>
  );
}
