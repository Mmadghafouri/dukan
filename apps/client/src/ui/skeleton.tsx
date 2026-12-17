import { cn } from "@/lib/utils";

// Grey block in the shape of the content, with a 1.4 s shimmer (off under reduced motion).
// Give it the size and radius of what it stands in for.
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-shimmer rounded-sm bg-linear-to-r from-skeleton via-page via-40% to-skeleton to-80% bg-size-[300%_100%]",
        className,
      )}
      {...props}
    />
  );
}
