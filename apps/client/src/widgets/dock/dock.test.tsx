import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { Dock } from "./dock";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => nav.pathname,
  Link: ({ href, ...props }: React.ComponentProps<"a">) => <a href={href} {...props} />,
}));

const cart = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/modules/cart/use-cart", () => ({ useCart: () => ({ data: { count: cart.count } }) }));

afterEach(cleanup);

function activeTabs(pathname: string) {
  nav.pathname = pathname;
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Dock />
    </NextIntlClientProvider>,
  );
  return screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);
}

test("marks the tab of the current page, and its inner pages", () => {
  expect(activeTabs("/")).toEqual(["Home"]);
  cleanup();
  expect(activeTabs("/account/profile")).toEqual(["Account"]);
});

test("slides the one pill to the tab's slot, and hides it on a page that is not a tab", () => {
  const pill = () => document.querySelector<HTMLElement>("nav > span[aria-hidden]")!;
  activeTabs("/cart");
  expect(pill().style.getPropertyValue("--at")).toBe("2");
  expect(pill().className).not.toContain("opacity-0");
  cleanup();
  activeTabs("/about");
  expect(pill().className).toContain("opacity-0");
});

test("leaves the pill on the last tab while it fades out on a page that is not a tab", () => {
  const pill = () => document.querySelector<HTMLElement>("nav > span[aria-hidden]")!;
  nav.pathname = "/cart";
  const view = render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Dock />
    </NextIntlClientProvider>,
  );
  nav.pathname = "/about";
  view.rerender(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Dock />
    </NextIntlClientProvider>,
  );
  expect(pill().style.getPropertyValue("--at")).toBe("2");
  expect(pill().className).toContain("opacity-0");
});

test("marks no tab on a page that is not a tab", () => {
  expect(activeTabs("/about")).toEqual([]);
  cleanup();
  expect(activeTabs("/cartoons")).toEqual([]);
});

test("shows the cart count on the Cart tab, and none for an empty cart", () => {
  cart.count = 3;
  activeTabs("/cart");
  expect(screen.getByRole("link", { name: "Cart, 3 items" }).textContent).toBe("Cart3");
  cleanup();
  cart.count = 0;
  activeTabs("/cart");
  expect(screen.getByRole("link", { name: "Cart, 0 items" }).textContent).toBe("Cart");
  cart.count = 0;
});
