"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { api } from "@/lib/api";
import { notify } from "@/ui/toaster";

/** Signs out, then a full page load home, so nothing of this account stays in memory. */
export function useSignOut() {
  const t = useTranslations("Account");
  const locale = useLocale();
  return useMutation({
    mutationFn: async () => {
      const { response } = await api.POST("/api/auth/signout");
      if (!response.ok) throw new Error(`POST /api/auth/signout answered ${response.status}`);
    },
    onSuccess: () => window.location.assign(getPathname({ href: "/", locale })),
    onError: () => notify.error(t("signOutFailed")),
  });
}
