import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { Price } from "./price";
import { ProductCard } from "./product-card";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));
// A visitor: no account, so no lists
vi.mock("@/lib/api", () => ({
  api: { GET: async () => ({ data: undefined, response: { status: 401 } }) },
}));
afterEach(cleanup);

const intl = (children: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>
    <NextIntlClientProvider locale="en" messages={messages}>
      {children}
    </NextIntlClientProvider>
  </QueryClientProvider>
);
const offer = {
  id: "64a000000000000000000001",
  priceCents: 89900,
  compareAtCents: 99900,
  condition: "new" as const,
  inStock: true,
  stock: 12,
  store: "TechHaus",
};
const product = {
  slug: "nova-x12-pro",
  title: "Nova X12 Pro",
  brand: "Nova",
  rating: 4.7,
  ratingCount: 2148,
  offer,
  usedFromCents: 64000,
  sellerCount: 5,
  createdAt: "2026-12-01T00:00:00.000Z",
};

test("shows the price, discount, sellers and the used price", () => {
  const { container } = render(intl(<ProductCard product={product} />));
  expect(screen.getByRole("link", { name: "Nova X12 Pro" }).getAttribute("href")).toBe(
    "/p/nova-x12-pro",
  );
  for (const text of ["$899", "$999", "-10%", "5 sellers", "Used from $640"]) {
    expect(container.textContent).toContain(text);
  }
});

test("says sold out, without a discount, when there is nothing to sell", () => {
  const { container } = render(
    intl(
      <ProductCard
        product={{ ...product, offer: undefined, usedFromCents: undefined, sellerCount: 0 }}
      />,
    ),
  );
  expect(container.textContent).toContain("Sold out");
  expect(container.textContent).not.toMatch(/\$|%|sellers/);
});

test("a used deal shows its grade and what it saves; a flash deal shows the stock left", () => {
  const used = {
    ...product,
    offer: {
      ...offer,
      priceCents: 64000,
      compareAtCents: undefined,
      condition: "used" as const,
      grade: "good" as const,
    },
    newFromCents: 89900,
  };
  const { container, rerender } = render(intl(<ProductCard product={used} kind="used" />));
  for (const text of ["Good", "Used · Nova", "Save $259", "$640", "New $899"]) {
    expect(container.textContent).toContain(text);
  }
  expect(container.textContent).not.toContain("Used from");
  rerender(intl(<ProductCard product={product} kind="deal" />));
  expect(container.textContent).toContain("12 left");
});

test("a price rolls to its new value", async () => {
  const { container, rerender } = render(intl(<Price cents={49850} />));
  expect(container.textContent).toBe("$498.50");
  rerender(intl(<Price cents={24850} />));
  await waitFor(() => expect(container.textContent).toBe("$248.50"));
});
