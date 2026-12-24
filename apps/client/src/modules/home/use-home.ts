"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import type { paths } from "@/lib/api-types";

export type HomeContent =
  paths["/api/home"]["get"]["responses"]["200"]["content"]["application/json"];

/** The hero slides, the order of the sections and the flash deals. */
export function useHome() {
  return useQuery({
    queryKey: ["home", useLocale()],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/home");
      if (!data) throw new Error(`GET /api/home answered ${response.status}`);
      return data;
    },
    // One retry, not three: the error screen with Try again shows in seconds, not ~20 s (B19)
    retry: 1,
  });
}

/** Counts down to a moment: hours, minutes and seconds in the page's digits. */
export function useCountdown(endsAt: string) {
  const locale = useLocale() as Locale;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now) / 1000));
  const parts = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map((n) =>
    formatNumber(n, locale, { minimumIntegerDigits: 2, useGrouping: false }),
  );
  return { over: left === 0, parts };
}
