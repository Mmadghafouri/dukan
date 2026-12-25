import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import { useCountdown } from "./use-home";

vi.mock("@/lib/api", () => ({ api: {} }));

const at = (seconds: number, locale = "en") =>
  renderHook(() => useCountdown(new Date(Date.now() + seconds * 1000).toISOString()), {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale={locale} messages={{}}>
        {children}
      </NextIntlClientProvider>
    ),
  }).result.current;

test("reads a day or more as days and hours, and less as a clock", () => {
  expect(at(6 * 86400 + 19 * 3600 + 30).text).toBe("6d 19h");
  expect(at(2 * 3600 + 5 * 60 + 9.5).text).toBe("02:05:09");
  expect(at(-5)).toMatchObject({ over: true, text: "00:00:00" });
});

test("uses the page's digits and words in Persian", () => {
  expect(at(6 * 86400 + 19 * 3600 + 30, "fa").text).toBe("۶ روز ۱۹ ساعت");
});
