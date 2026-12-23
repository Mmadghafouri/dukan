import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import ar from "@/i18n/messages/ar.json";
import ckb from "@/i18n/messages/ckb.json";
import en from "@/i18n/messages/en.json";
import fa from "@/i18n/messages/fa.json";
import { type Notice, useNoticeText } from "./use-notifications";

vi.mock("@/lib/api", () => ({ api: {} }));

const all = { en, fa, ar, ckb };
const KINDS = Object.keys(en.Notices.kinds) as Notice["kind"][];
const data = { order: "SA-10482", package: 3, store: "TechHaus", item: "Nova X12 Pro" };

function word(locale: keyof typeof all) {
  return renderHook(() => useNoticeText(), {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale={locale} messages={all[locale]} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    ),
  }).result.current;
}

const notice = (kind: Notice["kind"], createdAt: string): Notice => ({
  id: "1",
  category: "orders",
  kind,
  data: { ...data, refundCents: 12900, amountCents: 35000 },
  link: "/account/orders/SA-10482",
  read: false,
  createdAt,
});

test("words every kind in every language, with nothing left unfilled", () => {
  for (const locale of Object.keys(all) as (keyof typeof all)[]) {
    const w = word(locale);
    for (const kind of KINDS) {
      const { title, text } = w(notice(kind, "2026-12-23T10:00:00Z"));
      expect(`${title} ${text}`).not.toMatch(/[{}]|Notices\./);
    }
  }
  const en = word("en");
  expect(en(notice("package_sent", "2026-12-23T10:00:00Z")).title).toBe(
    "TechHaus sent package 3 of \u2066SA-\u206010482\u2069",
  );
  expect(en(notice("return_refunded", "2026-12-23T10:00:00Z")).title).toBe(
    "$129 was refunded to your wallet",
  );
});

test("says how long ago: now, minutes, hours, then the date", () => {
  const w = word("en");
  const now = Date.parse("2026-12-23T12:00:00Z");
  const when = (at: string) => w(notice("order_placed", at), now).when;
  expect(when("2026-12-23T11:59:40Z")).toBe("Just now");
  expect(when("2026-12-23T11:45:00Z")).toBe("15 min ago");
  expect(when("2026-12-23T10:00:00Z")).toBe("2 h ago");
  expect(when("2026-12-20T10:00:00Z")).toBe("Dec 20");
});
