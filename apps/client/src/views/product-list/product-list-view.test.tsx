import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { pageNumbers } from "./pages";
import { ProductListView } from "./product-list-view";

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ scroll, ...props }: React.ComponentProps<"a"> & { scroll?: boolean }) => (
    <a data-scroll={scroll} {...props} />
  ),
}));

const TOTAL = 30;
const card = (n: number) => ({
  slug: `p${n}`,
  title: `Product ${n}`,
  brand: "Nova",
  rating: 4,
  ratingCount: 1,
  sellerCount: 1,
});
const filters = {
  category: [{ value: "phones", label: "Phones", count: 30 }],
  brand: [
    { value: "nova", label: "Nova", count: 20 },
    { value: "orra", label: "Orra", count: 10 },
  ],
  store: [{ value: "techhaus", label: "TechHaus", count: 30 }],
  condition: [],
  rating: [],
  inStock: 30,
  discount: 3,
  price: { min: 16000, max: 124900 },
  fields: [
    {
      key: "storage",
      label: "Storage",
      kind: "choice",
      options: [{ value: "256gb", label: "256 GB", count: 7 }],
    },
    {
      key: "battery",
      label: "Battery",
      kind: "number",
      unit: "mAh",
      range: { min: 4000, max: 5200 },
    },
  ],
};
const phones = { slug: "phones", name: "Phones", count: 30, children: [] };
const tree = [{ slug: "electronics", name: "Electronics", count: 30, children: [phones] }];

let small = false;
beforeEach(() => {
  small = false;
  vi.stubGlobal("matchMedia", () => ({
    matches: !small,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  api.GET.mockImplementation(async (path: string, options) => {
    const page = options?.params.query.page ?? 1;
    const data: Record<string, unknown> = {
      "/api/categories": { categories: tree },
      "/api/brands": { brands: [{ slug: "nova", name: "Nova" }] },
      "/api/products": {
        products: Array.from({ length: 12 }, (_, i) => (page - 1) * 12 + i + 1)
          .filter((n) => n <= TOTAL)
          .map(card),
        total: TOTAL,
        page,
        pageSize: 12,
        filters,
      },
    };
    return { data: data[path], response: { status: 200 } };
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function open(search: string, props: { category?: string; brand?: string } = {}) {
  const onUrlUpdate = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate} hasMemory>
          <ProductListView {...props} />
        </NuqsTestingAdapter>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return () => onUrlUpdate.mock.calls.at(-1)?.[0] as { queryString: string; options: object };
}
const lastQuery = () =>
  api.GET.mock.calls.filter(([path]) => path === "/api/products").at(-1)?.[1].params.query;

test("the URL's filters reach the API and show as chips that take them off", async () => {
  const url = open(
    "?brand=nova&brand=orra&minPriceCents=15000&field=storage:256gb&field=battery:4500-&page=2",
    { category: "phones" },
  );
  expect(await screen.findByText("Product 13")).toBeTruthy();
  expect(lastQuery()).toMatchObject({
    category: "phones",
    brand: ["nova", "orra"],
    minPriceCents: 15000,
    field: ["storage:256gb", "battery:4500-"],
    page: 2,
  });
  for (const name of [/Remove filter ?Orra/, /From \$150/, /256 GB/, /Battery: From 4,500 mAh/]) {
    expect(screen.getAllByRole("button", { name }).length).toBeGreaterThan(0);
  }
  fireEvent.click(screen.getByRole("button", { name: /Remove filter ?Orra/ }));
  // Each change is a step Back can undo, and starts from the first page
  await waitFor(() =>
    expect(url()).toMatchObject({
      queryString: "?minPriceCents=15000&field=storage:256gb&field=battery:4500-&brand=nova",
      options: { history: "push" },
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
  await waitFor(() => expect(url().queryString).toBe(""));
});

test("a typed price becomes a filter, in Persian digits too; past the limit it is none", async () => {
  const url = open("");
  const box = await screen.findByLabelText("Price, Max", { selector: "input[inputmode]" });
  fireEvent.change(box, { target: { value: "۹۰۰" } });
  fireEvent.blur(box);
  await waitFor(() => expect(url().queryString).toBe("?maxPriceCents=90000"));
  const again = screen.getByLabelText("Price, Max", { selector: "input[inputmode]" });
  fireEvent.change(again, { target: { value: "$5,000" } });
  fireEvent.blur(again);
  await waitFor(() => expect(url().queryString).toBe(""));
});

test("ticking a grade narrows Used; unticking the last one leaves Used on", async () => {
  const url = open("?condition=new");
  fireEvent.click(await screen.findByRole("checkbox", { name: "Used · Good" }));
  await waitFor(() => expect(url().queryString).toBe("?condition=good"));
  fireEvent.click(screen.getByRole("checkbox", { name: "Used · Good" }));
  await waitFor(() => expect(url().queryString).toBe("?condition=used"));
});

test("category links keep the other filters", async () => {
  open("?brand=nova&page=2", { category: "phones" });
  const nav = await screen.findByRole("navigation", { name: "Category" });
  expect(within(nav).getByRole("link", { name: "Electronics" }).getAttribute("href")).toBe(
    "/c/electronics?brand=nova",
  );
});

test("a page past the end opens the last page", async () => {
  const url = open("?page=99");
  await waitFor(() =>
    expect(url()).toMatchObject({ queryString: "?page=3", options: { history: "replace" } }),
  );
  expect(await screen.findByText("Product 30")).toBeTruthy();
});

test("on a small screen Load more adds the next page below", async () => {
  small = true;
  const url = open("?page=2");
  expect(await screen.findByText("Product 13")).toBeTruthy();
  expect(await screen.findByText("Product 1")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));
  expect(await screen.findByText("Product 30")).toBeTruthy();
  expect(screen.getAllByRole("article")).toHaveLength(TOTAL);
  expect(url()).toMatchObject({ queryString: "?page=3", options: { history: "replace" } });
  expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
});

test("page numbers keep the ends and the neighbours", () => {
  expect(pageNumbers(1, 43)).toEqual([1, 2, 3, null, 43]);
  expect(pageNumbers(10, 43)).toEqual([1, null, 9, 10, 11, null, 43]);
  expect(pageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(pageNumbers(4, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(pageNumbers(1, 1)).toEqual([1]);
});
