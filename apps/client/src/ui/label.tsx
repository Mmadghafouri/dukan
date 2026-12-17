import { cn } from "@/lib/utils";

// Label above its field (inside a Field); point htmlFor at the field's id
export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-[13px] font-semibold text-text-body", className)} {...props} />;
}
