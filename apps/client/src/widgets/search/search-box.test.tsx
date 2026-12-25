import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { SearchBox } from "./search-box";

const push = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const answers: Record<string, unknown> = {
  "/api/auth/session": { user: { id: "1", name: "Sara Karimi" }, canRefresh: false },
  "/api/search/history": { recent: ["wool coat"], popular: ["nova x12"] },
  "/api/home": { slides: [], sections: [], flashDeals: null },
  "/api/search/suggest": {
    products: [
      {
        slug: "nova-x12",
        title: "Nova X12",
        brand: "Nova",
        rating: 4,
        ratingCount: 1,
        sellerCount: 1,
      },
    ],
    total: 1,
    categories: [{ slug: "phones", name: "Phones", count: 1 }],
    brands: [{ slug: "nova", name: "Nova", count: 0 }],
    stores: [],
  },
};

beforeEach(() => {
  api.GET.mockImplementation(async (path: string) => ({
    data: answers[path],
    response: { status: 200 },
  }));
  api.POST.mockResolvedValue({});
  api.DELETE.mockResolvedValue({});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <SearchBox />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const box = () => screen.getByRole("combobox");
const suggested = () => api.GET.mock.calls.filter(([path]) => path === "/api/search/suggest");

test("empty, it offers the recent and popular searches, and forgets one", async () => {
  fireEvent.focus(box());
  const recent = await screen.findByRole("link", { name: "wool coat" });
  expect(recent.getAttribute("href")).toBe("/search?q=wool%20coat");
  expect(screen.getByRole("link", { name: /nova x12/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove wool coat" }));
  await waitFor(() =>
    expect(api.DELETE).toHaveBeenCalledWith("/api/search/history", {
      params: { query: { q: "wool coat" } },
    }),
  );
});

test("typing asks once the words settle; a match links to its products, a name to its page", async () => {
  for (const value of ["n", "no", "nova"]) fireEvent.change(box(), { target: { value } });
  expect(suggested()).toHaveLength(0);
  const category = await screen.findByRole("link", { name: /Phones/ });
  expect(suggested().map(([, options]) => options.params.query.q)).toEqual(["nova"]);
  expect(category.getAttribute("href")).toBe("/search?q=nova&category=phones");
  expect(screen.getByText("Brands").parentElement?.querySelector("a")?.getAttribute("href")).toBe(
    "/b/nova",
  );
});

test("arrow keys walk the results and Esc closes them", async () => {
  fireEvent.change(box(), { target: { value: "nova" } });
  const first = await screen.findByRole("link", { name: /Nova X12/ });
  box().focus();
  fireEvent.keyDown(box(), { key: "ArrowDown" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Escape" });
  expect(document.activeElement).toBe(box());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("Enter remembers the words and opens the results; blank words do nothing", async () => {
  fireEvent.change(box(), { target: { value: "  " } });
  fireEvent.submit(box());
  expect(push).not.toHaveBeenCalled();
  fireEvent.change(box(), { target: { value: " nova & co " } });
  fireEvent.submit(box());
  expect(push).toHaveBeenCalledWith("/search?q=nova%20%26%20co");
  await waitFor(() =>
    expect(api.POST).toHaveBeenCalledWith("/api/search/history", { body: { q: "nova & co" } }),
  );
});
