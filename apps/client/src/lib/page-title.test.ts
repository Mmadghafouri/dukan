import { afterEach, expect, test, vi } from "vitest";
import { pageTitle } from "./page-title";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));
afterEach(() => vi.unstubAllGlobals());

const title = (slug = "x") => pageTitle("/api/products/{slug}", "fa", (p) => p.title, slug);

test("names the page in its language, with any letters in the slug", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ title: "نوا" }));
  vi.stubGlobal("fetch", fetch);
  expect(await title("کفش/1")).toEqual({ title: "نوا · Dukan" });
  expect(fetch.mock.calls[0]![0]).toContain(`/api/products/${encodeURIComponent("کفش/1")}`);
  expect(fetch.mock.calls[0]![1].headers["Accept-Language"]).toBe("fa");
});

test("keeps the plain title when the API is down", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
  expect(await title()).toEqual({});
});

test("makes the page a 404 when the API has no such product", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
  await expect(title()).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
});

test("keeps the plain title when a list has no such name", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ title: "" })));
  expect(await title()).toEqual({});
});

test("a name missing from a cached list is a 404 only once a fresh read agrees", async () => {
  const list = () =>
    pageTitle("/api/brands", "en", ({ brands: all }) => all.find((b) => b.slug === "kite")?.name);
  const fetch = vi.fn().mockImplementation(async () => Response.json({ brands: [] }));
  vi.stubGlobal("fetch", fetch);
  await expect(list()).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  expect(fetch).toHaveBeenCalledTimes(2);

  fetch.mockReset();
  fetch
    .mockResolvedValueOnce(Response.json({ brands: [] }))
    .mockResolvedValueOnce(Response.json({ brands: [{ slug: "kite", name: "Kite" }] }));
  expect(await list()).toEqual({ title: "Kite · Dukan" });
});

test("a malformed address (400) is a 404 page too", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 400 })));
  await expect(title()).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
});
