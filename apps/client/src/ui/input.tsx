import { cn } from "@/lib/utils";

// Shared by Input and Textarea: 1 px control line, ink on focus, red when aria-invalid.
// Mobile uses 15 px text so phones do not zoom, and the 14 px mobile radius.
export const fieldClass =
  "w-full min-w-0 rounded-md border border-line-control bg-surface px-3.5 text-sm text-ink transition-colors duration-(--duration-fast) ease-out placeholder:text-text-label focus-visible:border-ink aria-invalid:border-brand max-md:rounded-lg max-md:text-[15px]";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-11.5 max-md:h-13", className)} {...props} />;
}
