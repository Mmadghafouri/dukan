import { cn } from "@/lib/utils";

// Shared by Input and Textarea: 1 px control line, ink on focus, red when aria-invalid.
// Mobile uses 15 px text so phones do not zoom, and the 14 px mobile radius.
export const fieldClass =
  "w-full min-w-0 rounded-md border border-line-control bg-surface px-3.5 text-sm text-ink outline-none transition-colors duration-(--duration-fast) ease-out placeholder:text-text-label focus-visible:border-ink aria-invalid:border-brand max-md:rounded-lg max-md:text-[15px]";

// Emails, phone numbers and links read left to right even on right-to-left pages
const ltrTypes = new Set(["email", "tel", "url"]);

export function Input({ className, type, dir, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      dir={dir ?? (type && ltrTypes.has(type) ? "ltr" : undefined)}
      className={cn(fieldClass, "h-11.5 max-md:h-13", className)}
      {...props}
    />
  );
}
