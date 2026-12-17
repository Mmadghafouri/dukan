"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import { usePathname, useRouter } from "./navigation";
import type { Locale } from "./routing";

/**
 * Moves the current page to another language. The NEXT_LOCALE cookie keeps the choice for
 * visitors; a signed-in account also saves it to its profile.
 */
export function useSwitchLocale() {
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  return {
    locale,
    switchTo(next: Locale) {
      if (next === locale) return;
      if (queryClient.getQueryData(["me"])) {
        // A failed save only loses the profile copy; the cookie still keeps the choice.
        void api.PATCH("/api/me", { body: { locale: next } });
      }
      router.replace(pathname + window.location.search, { locale: next });
    },
  };
}
