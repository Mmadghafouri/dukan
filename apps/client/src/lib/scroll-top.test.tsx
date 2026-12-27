import { render } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { ScrollTop } from "./scroll-top";

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

beforeEach(() => {
  scroll.mockClear();
  path = "/";
  history.replaceState(null, "", "/");
});

test("a new page opens at the top; the first load and a filter change do not scroll", () => {
  const { rerender } = render(<ScrollTop />);
  expect(scroll).not.toHaveBeenCalled();
  rerender(<ScrollTop />); // same path: a filter change
  expect(scroll).not.toHaveBeenCalled();
  path = "/account";
  rerender(<ScrollTop />);
  expect(scroll).toHaveBeenCalledWith(0, 0);
});

test("back and forward and a #section link keep their place", () => {
  const { rerender } = render(<ScrollTop />);
  window.dispatchEvent(new PopStateEvent("popstate"));
  path = "/account";
  rerender(<ScrollTop />);
  history.replaceState(null, "", "/account/wallet#deposit");
  path = "/account/wallet";
  rerender(<ScrollTop />);
  expect(scroll).not.toHaveBeenCalled();
});

test("a link that asks to keep its place does not scroll", () => {
  const { rerender } = render(<ScrollTop />);
  const a = document.createElement("a");
  a.setAttribute("data-keep-scroll", "");
  document.body.append(a);
  a.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  path = "/c/laptops";
  rerender(<ScrollTop />);
  expect(scroll).not.toHaveBeenCalled();
  a.remove();
});
