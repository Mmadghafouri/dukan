import { cn } from "@/lib/utils";

/** An account's picture, or its initials on navy. Pass the size and text size in `className`. */
export function Avatar({
  name,
  url,
  className,
}: {
  name: string;
  url: string | null;
  className: string;
}) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
      <img src={url} alt="" className={cn("flex-none rounded-full object-cover", className)} />
    );
  }
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "flex flex-none items-center justify-center rounded-full bg-navy font-extrabold text-surface",
        className,
      )}
    >
      {initials}
    </span>
  );
}
