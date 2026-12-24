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
