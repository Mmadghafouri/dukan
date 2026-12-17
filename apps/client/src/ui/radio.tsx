"use client";

import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import { cn } from "@/lib/utils";

export const RadioGroup = BaseRadioGroup;

// Red accent when chosen; the white dot scales in over 150 ms
export function Radio({ className, ...props }: BaseRadio.Root.Props) {
  return (
    <BaseRadio.Root
      className={cn(
        "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-line-strong bg-surface transition-colors duration-(--duration-fast) ease-out data-checked:border-brand data-checked:bg-brand max-md:size-5.5",
        className,
      )}
      {...props}
    >
      <BaseRadio.Indicator className="size-2 rounded-full bg-surface transition-transform duration-(--duration-fast) ease-out data-ending-style:scale-0 data-starting-style:scale-0" />
    </BaseRadio.Root>
  );
}
