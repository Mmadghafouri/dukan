"use client";

import { Slider as Base } from "@base-ui/react/slider";

const thumb =
  "size-4.5 rounded-full border-3 border-brand bg-surface outline-none has-[:focus-visible]:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)] max-lg:size-7 max-lg:border-2 max-lg:border-ink";

/** Two thumbs on a line: red on desktop, larger and ink in the mobile sheet (frames). */
export function RangeSlider({
  labels,
  format,
  ...props
}: Omit<Base.Root.Props<number[]>, "format"> & {
  value: number[];
  /** The names of the lower and the upper thumb. */
  labels: [string, string];
  format: (value: number) => string;
}) {
  return (
    <Base.Root thumbAlignment="edge" thumbCollisionBehavior="none" {...props}>
      <Base.Control className="flex h-5 w-full cursor-pointer touch-none items-center max-lg:h-7">
        <Base.Track className="h-0.75 w-full rounded-full bg-line-control max-lg:h-1">
          <Base.Indicator className="rounded-full bg-brand max-lg:bg-ink" />
          {labels.map((label, i) => (
            <Base.Thumb
              key={label}
              index={i}
              getAriaLabel={() => label}
              getAriaValueText={(_, value) => format(value)}
              className={thumb}
            />
          ))}
        </Base.Track>
      </Base.Control>
    </Base.Root>
  );
}
