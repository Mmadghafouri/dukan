"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/utils";

type Option = { value: string; label: React.ReactNode };

// Grey track, white thumb that slides to the chosen option. A radio group underneath, so
// arrow keys move between options. Track radius 14, segment 10 (outer minus the 4 px padding).
export function Segmented({
  options,
  value,
  onValueChange,
  className,
  "aria-label": ariaLabel,
}: {
  options: Option[];
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  "aria-label": string;
}) {
  const thumbId = useId();
  return (
    <RadioGroup
      value={value}
      onValueChange={(v) => onValueChange(v as string)}
      aria-label={ariaLabel}
      className={cn(
        "grid h-11 auto-cols-fr grid-flow-col gap-1 rounded-lg bg-line-divider p-1",
        className,
      )}
    >
      {options.map((o) => (
        <Radio.Root
          key={o.value}
          value={o.value}
          className="relative flex min-w-0 cursor-pointer items-center justify-center rounded-sm px-2 text-sm font-semibold text-text-support transition-colors duration-(--duration-fast) ease-out data-checked:font-bold data-checked:text-ink"
        >
          {o.value === value && (
            <motion.span
              layoutId={thumbId}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="absolute inset-0 rounded-sm bg-surface shadow-[0_1px_2px_rgb(15_17_21/0.08),0_0_0_1px_var(--color-line-control)]"
            />
          )}
          <span className="relative truncate">{o.label}</span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
