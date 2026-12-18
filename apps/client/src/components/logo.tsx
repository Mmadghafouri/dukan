import { cn } from "@/lib/utils";

// Black rounded square with a white "d" and a dot at its top corner, then the wordmark.
// Brand name: the wordmark stays Latin in every language. `mark`: the 44 px tile alone (mobile tab roots).
export function Logo({
  small,
  mark,
  className,
}: {
  small?: boolean;
  mark?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex items-center gap-2", className)} dir="ltr">
      <span
        className={cn(
          "relative flex items-center justify-center bg-ink font-sans font-extrabold text-surface",
          mark ? "size-11 rounded-lg text-2xl" : "rounded-sm",
          !mark && (small ? "size-8 text-lg" : "size-8.5 text-[19px]"),
        )}
        aria-hidden
      >
        d
        <span
          className={cn(
            "absolute -end-0.75 -top-0.75 rounded-full border-2 border-ink bg-surface",
            mark ? "size-2.75" : "size-2.5",
          )}
        />
      </span>
      {!mark && (
        <span
          className={cn(
            "font-sans font-extrabold tracking-[-0.03em] text-ink",
            small ? "text-[19px]" : "text-[21px]",
          )}
        >
          Dukan
        </span>
      )}
    </span>
  );
}
