import { MARK } from "@/lib/logo-svg";
import { cn } from "@/lib/utils";

// The shop sign (a red sign with a white "d" hanging from a black bracket), then the wordmark.
// Brand name: the wordmark stays Latin in every language. `mark`: the 44 px sign alone (mobile tab roots).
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
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className={cn("flex-none", mark ? "size-11" : small ? "size-8" : "size-8.5")}
        aria-hidden
      >
        <path d={MARK.bracket} className="stroke-ink" strokeWidth={3.2} strokeLinecap="round" />
        <path d={MARK.chains} className="stroke-ink" strokeWidth={2} />
        <rect {...MARK.sign} className="fill-brand" />
        <circle {...MARK.bowl} className="stroke-surface" strokeWidth={3.6} />
        <path d={MARK.stem} className="stroke-surface" strokeWidth={3.6} strokeLinecap="round" />
      </svg>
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
