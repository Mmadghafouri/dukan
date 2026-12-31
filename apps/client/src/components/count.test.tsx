import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Count } from "./count";

// The figures skip animation under jsdom; these tests pose as a browser to watch the count
beforeEach(() => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 Chrome/140");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const intl = (children: React.ReactNode) => (
  <NextIntlClientProvider locale="en" messages={{}}>
    {children}
  </NextIntlClientProvider>
);

const counted = { timeout: 3000 };

test("a figure counts up as soon as it is on the page, without scrolling, then rolls to a new value", async () => {
  const { container, rerender } = render(intl(<Count value={120} />));
  expect(container.textContent).toBe("0");
  await waitFor(() => expect(container.textContent).toBe("120"), counted);
  rerender(intl(<Count value={95} />));
  await waitFor(() => expect(container.textContent).toBe("95"), counted);
});

test("a rating keeps its one decimal while it rolls", async () => {
  const { container } = render(intl(<Count value={4.6} options={{ minimumFractionDigits: 1 }} />));
  expect(container.textContent).toBe("0.0");
  await waitFor(() => expect(container.textContent).toBe("4.6"), counted);
});
