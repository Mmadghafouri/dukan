"use client";

import { useTranslations } from "next-intl";
import { notify } from "@/ui/toaster";

/** Shares the open page with the device's share sheet, or copies its link where there is none. */
export function useShare() {
  const t = useTranslations("Common");
  return async (title = document.title) => {
    const url = window.location.origin + window.location.pathname;
    if (navigator.share) {
      // Closing the share sheet rejects; there is nothing to tell
      await navigator.share({ title, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      notify.success(t("linkCopied"));
    } catch {
      notify.error(t("linkNotCopied"));
    }
  };
}
