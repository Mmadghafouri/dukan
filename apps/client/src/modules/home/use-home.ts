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

/**
 * Counts down to a moment, in the page's digits: "6d 19h" while a day or more is left (a run of
 * hours like 163:42:25 is hard to read), then hours, minutes and seconds. `text` is the whole
 * time, joined as it reads.
 */
export function useCountdown(endsAt: string) {
  const locale = useLocale() as Locale;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now) / 1000));
  const days = Math.floor(left / 86400) > 0;
  // English reads "6d 19h"; the other languages have no one-letter units, so their short words
  const unit = (n: number, name: "day" | "hour") =>
    formatNumber(n, locale, {
      style: "unit",
      unit: name,
      unitDisplay: locale === "en" ? "narrow" : "short",
    });
  const parts = days
    ? [unit(Math.floor(left / 86400), "day"), unit(Math.floor(left / 3600) % 24, "hour")]
    : [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map((n) =>
        formatNumber(n, locale, { minimumIntegerDigits: 2, useGrouping: false }),
      );
  return { over: left === 0, days, parts, text: parts.join(days ? " " : ":") };
}
