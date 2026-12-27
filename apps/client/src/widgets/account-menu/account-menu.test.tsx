import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { api } from "@/lib/api";
import { notify } from "@/ui/toaster";
import { AccountMenu } from "./account-menu";

vi.mock("@/lib/api", () => ({ api: { GET: vi.fn(), POST: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  getPathname: () => "/",
  usePathname: () => "/account",
}));
vi.mock("./language-sheet", () => ({ LanguageSheet: () => null }));
// jsdom has no ResizeObserver; the sticky menu only needs it in a browser
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

afterEach(cleanup);

function renderMenu(roles: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["me"], {
    name: "Sara Karimi",
    email: null,
    avatarUrl: null,
    roles,
    createdAt: "2026-03-01T00:00:00.000Z",
  });
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <AccountMenu />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

test("marks the current page and tags only sellers", () => {
  renderMenu(["user", "seller"]);
  expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
  expect(screen.queryByText("Seller")).not.toBeNull();
  cleanup();
  renderMenu(["user"]);
  expect(screen.queryByText("Seller")).toBeNull();
});

test("says so when signing out fails, and stays on the page", async () => {
  const error = vi.spyOn(notify, "error").mockReturnValue(1);
  vi.mocked(api.POST).mockRejectedValueOnce(new TypeError("Failed to fetch"));
  renderMenu(["user"]);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(error).toHaveBeenCalledWith("Could not sign you out. Try again."));
  expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeNull();
});

test("links the seller and admin panels only once the account has that role", () => {
  renderMenu(["user"]);
  expect(screen.queryByRole("link", { name: "Seller panel" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Admin panel" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Become a seller" })).toBeNull();
  cleanup();
  renderMenu(["user", "seller", "superadmin"]);
  expect(screen.getByRole("link", { name: "Seller panel" }).getAttribute("href")).toBe(
    "/seller/dashboard",
  );
  expect(screen.getByRole("link", { name: "Admin panel" }).getAttribute("href")).toBe("/admin");
  expect(screen.queryByRole("link", { name: "Become an admin" })).toBeNull();
});
