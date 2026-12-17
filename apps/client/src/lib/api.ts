import createClient from "openapi-fetch";
import type { paths } from "./api-types";

// Same-origin calls go through the /api/* rewrite in next.config.ts.
// shortcut: relative URLs only work in the browser; server components will need an absolute
// API_URL base (and the request's cookies) once the first one fetches data.
export const api = createClient<paths>({ baseUrl: "" });
