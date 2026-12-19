import { afterEach, expect, test, vi } from "vitest";
import { api, fetchWithRefresh } from "./api";

const unauthorized = () => Response.json({ error: { code: "unauthorized" } }, { status: 401 });

function stubFetch(...responses: Response[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", (input: Request | string) => {
    calls.push(typeof input === "string" ? input : input.url);
    return Promise.resolve(responses.shift()!);
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

test("sends the page's language", async () => {
  document.documentElement.lang = "fa";
  let sent: string | null = null;
  vi.stubGlobal("fetch", (request: Request) => {
    sent = request.headers.get("Accept-Language");
    return Promise.resolve(Response.json({ categories: [] }));
  });
  await api.GET("/api/categories", { baseUrl: "http://x" });
  expect(sent).toBe("fa");
});

test("refreshes once on an expired session and retries the request", async () => {
  const calls = stubFetch(unauthorized(), new Response(null), Response.json({ ok: true }));
  const res = await fetchWithRefresh(new Request("http://x/api/me"));
  expect(res.status).toBe(200);
  expect(calls).toEqual(["http://x/api/me", "/api/auth/refresh", "http://x/api/me"]);
});

test("gives back the 401 when the refresh fails, without a second retry", async () => {
  const calls = stubFetch(unauthorized(), unauthorized());
  const res = await fetchWithRefresh(new Request("http://x/api/me"));
  expect(res.status).toBe(401);
  expect(calls).toHaveLength(2);
});

test("does not refresh on a wrong password", async () => {
  const wrong = Response.json({ error: { code: "wrong_credentials" } }, { status: 401 });
  const calls = stubFetch(wrong);
  const res = await fetchWithRefresh(new Request("http://x/api/auth/signin", { method: "POST" }));
  expect(res.status).toBe(401);
  expect(calls).toHaveLength(1);
});

test("requests failing together share one refresh", async () => {
  const calls = stubFetch(
    unauthorized(),
    unauthorized(),
    new Response(null),
    new Response(null),
    new Response(null),
  );
  await Promise.all([
    fetchWithRefresh(new Request("http://x/api/me")),
    fetchWithRefresh(new Request("http://x/api/me/sessions")),
  ]);
  expect(calls.filter((url) => url === "/api/auth/refresh")).toHaveLength(1);
});
