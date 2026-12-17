import { cn } from "@/lib/utils";
import { fieldClass } from "@/ui/input";

export function Textarea({ className, rows = 3, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cn(fieldClass, "resize-y py-2.5 max-md:resize-none max-md:py-3", className)}
      {...props}
    />
  );
}
