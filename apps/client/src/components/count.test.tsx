import { cleanup, render, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import { Count } from "./count";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const intl = (children: React.ReactNode) => (
  <NextIntlClientProvider locale="en" messages={{}}>
    {children}
  </NextIntlClientProvider>
);

// An observer that only reports once the test says the figure scrolled in
function stubObserver() {
  const seen: (() => void)[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private report: IntersectionObserverCallback) {}
      observe(target: Element) {
        seen.push(() =>
          this.report(
            [{ target, isIntersecting: true } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          ),
        );
      }
      unobserve() {}
      disconnect() {}
    },
  );
  return () => seen.forEach((report) => report());
}

test("a figure waits at 0 off screen, counts up once it shows, then rolls to a new value", async () => {
  const scrollIn = stubObserver();
  const { container, rerender } = render(intl(<Count value={120} />));
  expect(container.textContent).toBe("0");
  scrollIn();
  await waitFor(() => expect(container.textContent).toBe("120"));
  rerender(intl(<Count value={95} />));
  await waitFor(() => expect(container.textContent).toBe("95"));
});

test("a rating keeps its one decimal while it rolls", async () => {
  const scrollIn = stubObserver();
  const { container } = render(intl(<Count value={4.6} options={{ minimumFractionDigits: 1 }} />));
  expect(container.textContent).toBe("0.0");
  scrollIn();
  await waitFor(() => expect(container.textContent).toBe("4.6"));
});
