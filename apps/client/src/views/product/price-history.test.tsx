import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import fa from "@/i18n/messages/fa.json";
import { PriceHistory, priceScale, usePriceChart } from "./price-history";

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
afterEach(cleanup);

const months = [1, 2, 3, 4, 5, 6].map(
  (m) => `2026-${String(m + 6).padStart(2, "0")}-01T00:00:00.000Z`,
);
const nova = {
  points: [999, 999, 979, 949, 929, 899].map((d, i) => ({
    at: months[i]!,
    newCents: d * 100,
    usedCents: [780, 760, 720, 690, 665, 640][i]! * 100,
  })),
  new: { lowestCents: 89900, highestCents: 99900, currentCents: 89900 },
  used: { lowestCents: 64000, highestCents: 78000, currentCents: 64000 },
};

function Chart({ slug }: { slug: string }) {
  const history = usePriceChart(slug);
  return history ? <PriceHistory history={history} /> : <p>no chart</p>;
}
const show = (body: unknown, locale = "en") => {
  api.GET.mockResolvedValue({ data: body, response: { status: 200 } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale={locale} messages={locale === "fa" ? fa : en}>
        <Chart slug="x" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
};

test("gridlines are whole, round steps that hold every price", () => {
  // The frame's axis: $600 to $1,050 in steps of $150
  expect(priceScale([64000, 99900], 3)).toEqual({ low: 60000, step: 15000 });
  expect(priceScale([2900, 3200], 3)).toEqual({ low: 2900, step: 100 });
});

test("draws both prices with how far each moved", async () => {
  show(nova);
  expect(
    await screen.findAllByText("The new price is down $100 and the used price down $140."),
  ).toHaveLength(1);
  expect(
    screen.getByText("Last 6 months. The new price is down $100 and the used price down $140."),
  ).toBeDefined();
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(screen.getByText("down $140")).toBeDefined();
});

test("writes the dates and prices in Persian", async () => {
  show(nova, "fa");
  expect(await screen.findAllByText(/۸۹۹/)).not.toHaveLength(0);
  expect(screen.getAllByText("تیر")).not.toHaveLength(0);
});

test("a product whose price never moved shows no chart", async () => {
  show({
    points: [{ at: months[0], newCents: 89900, usedCents: null }],
    new: { lowestCents: 89900, highestCents: 89900, currentCents: 89900 },
    used: null,
  });
  expect(await screen.findByText("no chart")).toBeDefined();
});
