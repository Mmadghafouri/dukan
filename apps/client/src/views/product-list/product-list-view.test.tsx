import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { pageNumbers } from "./pages";
import { storeInitials } from "../store/store-card";
import { StoreView } from "../store/store-view";
import type { Preset } from "@/modules/catalog/presets";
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
  usePathname: () => "/",
  useRouter: () => ({ push: () => {} }),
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

function open(
  search: string,
  props: { category?: string; brand?: string; store?: string; preset?: Preset } = {},
) {
  const onUrlUpdate = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate} hasMemory>
          {props.store ? <StoreView slug={props.store} /> : <ProductListView {...props} />}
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

test("Best sellers ranks this week's sales; its own box and chip change the window", async () => {
  const url = open("?brand=nova", { preset: "best" });
  expect(await screen.findByRole("heading", { name: "Best sellers" })).toBeTruthy();
  expect(lastQuery()).toMatchObject({ sort: "best_selling", soldWithin: 7, brand: ["nova"] });
  // Taking the preset off opens all products with the other filters kept
  const chip = await screen.findByRole("link", { name: /Best selling.*opens all products/ });
  expect(chip.getAttribute("href")).toBe("/search?brand=nova");
  fireEvent.click(screen.getByRole("radio", { name: /This month/ }));
  await waitFor(() => expect(url().queryString).toBe("?brand=nova&soldWithin=30"));
  fireEvent.click(await screen.findByRole("button", { name: /Remove filter ?Sold this month/ }));
  // Back to its default, the window leaves the URL
  await waitFor(() => expect(url().queryString).toBe("?brand=nova"));
});

test("Deals always asks for a discount, Used for used products, New for this month", async () => {
  open("?minDiscount=20&discount=true", { preset: "deals" });
  await screen.findByRole("heading", { name: "Deals" });
  expect(lastQuery()).toMatchObject({ discount: "true", minDiscount: 20 });
  const discount = await screen.findByRole("checkbox", { name: /Has a discount/ });
  expect(discount.hasAttribute("data-disabled")).toBe(true);
  expect(screen.queryByRole("button", { name: /Remove filter ?Has a discount/ })).toBeNull();
  cleanup();
  open("?condition=new", { preset: "used" });
  await screen.findByRole("heading", { name: "Used & refurbished" });
  expect(lastQuery()).toMatchObject({ condition: ["used"] });
  cleanup();
  open("?minDiscount=20", { preset: "new" });
  await screen.findByRole("heading", { name: "New arrivals" });
  // Another page's window does nothing here
  expect(lastQuery()).toMatchObject({ sort: "newest", addedWithin: 30, minDiscount: undefined });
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

// Nothing is under $10; the words themselves match with a typo
function emptyUnderTenDollars() {
  const answer = api.GET.getMockImplementation()!;
  api.GET.mockImplementation(async (path: string, options) => {
    const response = { status: 200 };
    if (path === "/api/search/did-you-mean") {
      return { data: { suggestions: ["Nova X12 Pro"] }, response };
    }
    if (path === "/api/search/history")
      return { data: { recent: [], popular: ["shoes"] }, response };
    if (path === "/api/products" && options.params.query.maxPriceCents === 1000) {
      return { data: { products: [], total: 0, page: 1, pageSize: 12, filters }, response };
    }
    return answer(path, options);
  });
}

test("a search its filters empty offers a correction, the filters and the closest matches", async () => {
  emptyUnderTenDollars();
  const url = open("?q=nova+x21&maxPriceCents=1000");
  expect(await screen.findByRole("heading", { name: "No results for “nova x21”" })).toBeTruthy();
  const meant = await screen.findByRole("link", { name: "Nova X12 Pro" });
  expect(meant.getAttribute("href")).toBe("/search?q=Nova%20X12%20Pro");
  expect(screen.getByText("Remove a filter")).toBeTruthy();
  expect(await screen.findByText("Closest matches")).toBeTruthy();
  expect(await screen.findByText("Product 4")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Remove filter ?Up to \$10/ }));
  await waitFor(() => expect(url().queryString).toBe("?q=nova+x21"));
  expect(await screen.findByRole("heading", { name: "Results for “nova x21”" })).toBeTruthy();
});

test("an empty category without a search keeps the filters beside it", async () => {
  emptyUnderTenDollars();
  open("?maxPriceCents=1000", { category: "phones" });
  expect(await screen.findByText("No products match")).toBeTruthy();
  expect(screen.queryByText("Check the spelling")).toBeNull();
});

const store = {
  slug: "new-shop",
  name: "New Shop",
  startedAt: "2026-12-01T00:00:00.000Z",
  trust: { rating: 0, ratingCount: 0, happyPercent: 0, soldCount: 0 },
  warrantyMonths: 0,
  productCount: 30,
  categories: [{ value: "phones", label: "Phones", count: 30 }],
  brands: [],
};

test("a store lists only its own products and shows no score before its first rating", async () => {
  const answer = api.GET.getMockImplementation()!;
  api.GET.mockImplementation(async (path: string, options) =>
    path === "/api/stores/{slug}"
      ? { data: store, response: { status: 200 } }
      : answer(path, options),
  );
  open("?brand=nova", { store: "new-shop" });
  expect(await screen.findByText("Product 1")).toBeTruthy();
  expect(lastQuery()).toMatchObject({ store: ["new-shop"], brand: ["nova"] });
  expect(screen.queryByRole("group", { name: "Sellers" })).toBeNull();
  expect(screen.queryByText("happy buyers")).toBeNull();
  for (const link of screen.getAllByRole("link", { name: /^Phones/ })) {
    expect(link.getAttribute("href")).toBe("/s/new-shop?category=phones&brand=nova");
  }
});

test("a store that does not exist is a 404", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  api.GET.mockImplementation(async () => ({ response: { status: 404 } }));
  const failed = vi.fn((e: ErrorEvent) => e.preventDefault());
  window.addEventListener("error", failed);
  open("", { store: "nobody" });
  await waitFor(() => expect(failed.mock.calls[0]?.[0].message).toContain("404"));
  window.removeEventListener("error", failed);
});

test("store initials come from the capitals", () => {
  expect(["TechHaus", "Mobile Hub", "Dukan", "فروشگاه"].map(storeInitials)).toEqual([
    "TH",
    "MH",
    "D",
    "ف",
  ]);
});

test("page numbers keep the ends and the neighbours", () => {
  expect(pageNumbers(1, 43)).toEqual([1, 2, 3, null, 43]);
  expect(pageNumbers(10, 43)).toEqual([1, null, 9, 10, 11, null, 43]);
  expect(pageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(pageNumbers(4, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(pageNumbers(1, 1)).toEqual([1]);
});
