"use client";

import { Drawer as Base } from "@base-ui/react/drawer";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { closeButtonClass } from "@/ui/dialog";

export const Sheet = Base.Root;
export const SheetTrigger = Base.Trigger;
export const SheetClose = Base.Close;

// Bottom sheet: 28 px top radius, grab handle, dimmed page. It follows the finger while
// dragged (Base UI's --drawer-swipe-movement-y) and slides away when swiped down.
// With an `action` (Filter sheet) Close moves to the start and the title to the centre; a `footer`
// stays below the scrolling content. An `icon` and `description` sit beside the title (M-Product's
// Added to your cart).
export function SheetContent({
  title,
  icon,
  description,
  action,
  footer,
  className,
  children,
  ...props
}: Base.Popup.Props & {
  title: string;
  icon?: React.ReactNode;
  description?: string;
  action?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const t = useTranslations("Common");
  const close = (
    <Base.Close className={closeButtonClass} aria-label={t("close")}>
      <X className="size-5" strokeWidth={1.8} aria-hidden />
    </Base.Close>
  );
  return (
    <Base.Portal>
      <Base.Backdrop className="fixed inset-0 z-50 bg-ink opacity-[calc(0.45*(1-var(--drawer-swipe-progress)))] transition-opacity duration-(--duration-base) ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0" />
      <Base.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
        <Base.Popup
          className={cn(
            "flex max-h-[85dvh] w-full max-w-xl translate-y-(--drawer-swipe-movement-y) flex-col rounded-t-sheet bg-surface pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-transform duration-(--duration-base) ease-out outline-none data-ending-style:translate-y-full data-starting-style:translate-y-full data-swiping:duration-0 data-swiping:select-none",
            className,
          )}
          {...props}
        >
          <span
            aria-hidden
            className="mx-auto mt-2 h-1.25 w-10 shrink-0 rounded-full bg-line-control"
          />
          {action ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-5 pt-3 pb-2">
              {close}
              <Base.Title className="text-lg font-extrabold">{title}</Base.Title>
              <div className="justify-self-end">{action}</div>
            </div>
          ) : (
            <div className="flex items-center gap-3 px-5 pt-3 pb-2">
              {icon}
              <div className="min-w-0 flex-1">
                <Base.Title className="text-lg font-extrabold">{title}</Base.Title>
                {description && (
                  <Base.Description className="text-[12.5px] text-text-label tabular-nums">
                    {description}
                  </Base.Description>
                )}
              </div>
              {close}
            </div>
          )}
          <Base.Content className="overflow-y-auto overscroll-contain px-5">
            {children}
          </Base.Content>
          {footer && <div className="border-t border-line-divider px-5 pt-3">{footer}</div>}
        </Base.Popup>
      </Base.Viewport>
    </Base.Portal>
  );
}
