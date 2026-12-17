"use client";

import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { Toaster as Sonner, toast, type ExternalToast } from "sonner";

const icon = (Icon: typeof Info) => <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />;

// Each type has one colour, shared by the toast, its border, the icon tile and the action button.
// Sonner restyled to the UI kit: bottom centre, 4 s, up to 3 shown; above the tab dock on phones.
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      duration={4000}
      visibleToasts={3}
      closeButton
      dir="auto"
      mobileOffset={{ bottom: "98px" }}
      icons={{
        success: icon(CircleCheck),
        info: icon(Info),
        warning: icon(TriangleAlert),
        error: icon(CircleAlert),
        close: <X className="size-3" strokeWidth={2.4} aria-hidden />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group relative flex w-[380px] max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border p-3.5 font-sans shadow-float",
          icon: "flex size-8 shrink-0 items-center justify-center rounded-[10px]",
          content: "flex min-w-0 flex-1 flex-col",
          title: "text-sm leading-[18px] font-bold",
          description: "truncate text-[12.5px] leading-[17px] text-text-support",
          actionButton:
            "flex h-8 shrink-0 cursor-pointer items-center rounded-[10px] px-3 text-[12.5px] font-bold whitespace-nowrap [&]:text-surface",
          closeButton:
            "absolute -start-2 -top-2 flex size-5.5 cursor-pointer items-center justify-center rounded-full border bg-surface",
          success:
            "bg-success-tint border-success-border [&_[data-title]]:text-success-text [&_[data-icon]]:bg-success-text/12 [&_[data-icon]]:text-success-text [&_[data-action]]:bg-success-text [&_[data-close-button]]:border-success-border [&_[data-close-button]]:text-success-text",
          info: "bg-navy-tint border-navy-border [&_[data-title]]:text-navy-text [&_[data-icon]]:bg-navy-text/10 [&_[data-icon]]:text-navy-text [&_[data-action]]:bg-navy-text [&_[data-close-button]]:border-navy-border [&_[data-close-button]]:text-navy-text",
          warning:
            "bg-amber-tint border-amber-border [&_[data-title]]:text-amber-text [&_[data-icon]]:bg-amber-text/12 [&_[data-icon]]:text-amber-text [&_[data-action]]:bg-amber-text [&_[data-close-button]]:border-amber-border [&_[data-close-button]]:text-amber-text",
          error:
            "bg-error-tint border-error-border [&_[data-title]]:text-error-text [&_[data-icon]]:bg-error-text/10 [&_[data-icon]]:text-error-text [&_[data-action]]:bg-error-text [&_[data-close-button]]:border-error-border [&_[data-close-button]]:text-error-text",
        },
      }}
    />
  );
}

// Use these instead of Sonner's toast: errors stay until dismissed
export const notify = {
  success: (title: string, options?: ExternalToast) => toast.success(title, options),
  info: (title: string, options?: ExternalToast) => toast.info(title, options),
  warning: (title: string, options?: ExternalToast) => toast.warning(title, options),
  error: (title: string, options?: ExternalToast) =>
    toast.error(title, { duration: Infinity, ...options }),
};
