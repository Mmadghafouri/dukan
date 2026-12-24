import { expect, test } from "vitest";
import { isPageLink } from "./nav-progress";

const click = (html: string, init: MouseEventInit = {}) => {
  document.body.innerHTML = html;
  const target = document.querySelector("[data-hit]")!;
  const e = new MouseEvent("click", { button: 0, bubbles: true, ...init });
  Object.defineProperty(e, "target", { value: target });
  return isPageLink(e);
};

test("starts for a plain click on a link to another page of the site", () => {
  expect(click('<a href="/en/p/nova"><span data-hit>Nova</span></a>')).toBe(true);
  expect(click('<a data-hit href="?sort=newest">Newest</a>')).toBe(true);
});

test("ignores new tabs, other sites, downloads, the same page and non-links", () => {
  expect(click('<a data-hit href="/en/p/nova">x</a>', { ctrlKey: true })).toBe(false);
  expect(click('<a data-hit href="/en/p/nova" target="_blank">x</a>')).toBe(false);
  expect(click('<a data-hit href="https://example.com/">x</a>')).toBe(false);
  expect(click('<a data-hit href="/file.pdf" download>x</a>')).toBe(false);
  expect(click(`<a data-hit href="${location.pathname}">x</a>`)).toBe(false);
  expect(click("<button data-hit>x</button>")).toBe(false);
  expect(click('<a data-hit href="/en/checkout/address" aria-disabled="true">x</a>')).toBe(false);
});
