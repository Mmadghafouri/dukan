"use client";

import { Switch as Base } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

// 52 × 32 track, 24 px knob, ink when on (PRD, Components for code); the knob slides in 150 ms
export function Switch({ className, ...props }: Base.Root.Props) {
  return (
    <Base.Root
      className={cn(
        "flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-full bg-line-strong p-1 transition-colors duration-(--duration-fast) ease-out data-checked:bg-ink",
        className,
      )}
      {...props}
    >
      <Base.Thumb className="size-6 rounded-full bg-surface shadow-[0_1px_2px_rgb(15_17_21/0.12)] transition-transform duration-(--duration-fast) ease-out data-checked:translate-x-5 rtl:data-checked:-translate-x-5" />
    </Base.Root>
  );
}
