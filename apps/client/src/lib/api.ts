import createClient from "openapi-fetch";
import type { paths } from "./api-types";

// One refresh at a time: requests that fail together wait for the same /refresh call, since
// the refresh token rotates and a second use would revoke the whole session family.
let refreshing: Promise<boolean> | null = null;

/** Swaps the refresh cookie for new cookies; true when signed in again. */
export function refresh() {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST" })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => (refreshing = null));
  return refreshing;
}

async function isExpiredSession(res: Response) {
  if (res.status !== 401) return false;
  // wrong_credentials and telegram_failed are also 401s; only "unauthorized" means a missing session
  const body = await res
    .clone()
    .json()
    .catch(() => null);
  return body?.error?.code === "unauthorized";
}

/** Fetch that, when the 15-minute access cookie has expired, refreshes once and retries. */
export async function fetchWithRefresh(request: Request) {
  const retry = request.clone();
  const res = await fetch(request);
  if (request.url.endsWith("/api/auth/refresh") || !(await isExpiredSession(res))) return res;
  return (await refresh()) ? fetch(retry) : res;
}

// Same-origin calls go through the /api/* rewrite in next.config.ts.
// shortcut: relative URLs only work in the browser; server components will need an absolute
// API_URL base (and the request's cookies) once the first one fetches data.
export const api = createClient<paths>({ baseUrl: "", fetch: fetchWithRefresh });

// The server answers in the page's language, which can differ from the browser's
api.use({
  onRequest({ request }) {
    request.headers.set("Accept-Language", document.documentElement.lang);
    return request;
  },
});
