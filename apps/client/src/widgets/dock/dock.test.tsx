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

test("marks no tab on a page that is not a tab", () => {
  expect(activeTabs("/about")).toEqual([]);
  cleanup();
  expect(activeTabs("/cartoons")).toEqual([]);
});
