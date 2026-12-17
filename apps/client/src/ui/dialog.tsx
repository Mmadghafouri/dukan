"use client";

import { Dialog as Base } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export const Dialog = Base.Root;
export const DialogTrigger = Base.Trigger;
export const DialogClose = Base.Close;

// Grey 44 px circle with an X, used by dialogs and sheets
export const closeButtonClass =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-soft text-ink transition-colors duration-(--duration-fast) ease-out hover:bg-line-control";

// Modal: dims the page and scales in from 0.98 over 220 ms. Adding an address is the one modal.
export function DialogContent({ className, children, ...props }: Base.Popup.Props) {
  return (
    <Base.Portal>
      <Base.Backdrop className="fixed inset-0 z-50 bg-ink/45 transition-opacity duration-(--duration-base) ease-out data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <Base.Popup
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl bg-surface p-6 transition-[opacity,scale] duration-(--duration-base) ease-out outline-none data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0 max-md:rounded-3xl max-md:p-5",
          className,
        )}
        {...props}
      >
        {children}
      </Base.Popup>
    </Base.Portal>
  );
}

// Title row with the close button at the end
export function DialogHeader({ title, description }: { title: string; description?: string }) {
  const t = useTranslations("Common");
  return (
    <div className="flex items-start gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Base.Title className="text-lg font-extrabold">{title}</Base.Title>
        {description && (
          <Base.Description className="text-[13.5px] text-text-support">
            {description}
          </Base.Description>
        )}
      </div>
      <Base.Close className={closeButtonClass} aria-label={t("close")}>
        <X className="size-5" strokeWidth={1.8} aria-hidden />
      </Base.Close>
    </div>
  );
}
