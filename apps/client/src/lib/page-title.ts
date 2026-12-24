import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import type { paths } from "./api-types";

type Answer<Path extends keyof paths> = paths[Path] extends {
  get: { responses: { 200: { content: { "application/json": infer Body } } } };
}
  ? Body
  : never;

// shortcut: a product's title request counts as a view, at most once an hour per language; give the API a way to skip the count if Most viewed must be exact
async function read(path: string, locale: string): Promise<unknown> {
  "use cache";
  cacheLife("hours");
  const url = `${process.env.API_URL ?? "http://localhost:4000"}${path}`;
  const res = await fetch(url, { headers: { "Accept-Language": locale } });
  if (res.status === 404) {
    cacheLife("seconds"); // it may be published any moment, and now this answer is a 404 page
    return null;
  }
  if (!res.ok) throw new Error(`GET ${path} answered ${res.status}`);
  return res.json();
}

/**
 * "Nova X12 Pro · Dukan" in the browser tab. The plain store name stays when the API has no
 * answer. When the API answers 404 for the slug, the page is a 404 (B13): search engines get the
 * status; browsers, whose page already streams, get the not-found page with noindex. A name
 * missing from a cached list (brands, categories) is not a 404: that list may be an hour old.
 */
export async function pageTitle<Path extends keyof paths>(
  path: Path,
  locale: string,
  name: (body: Answer<Path>) => string | undefined,
  slug = "",
): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) return {};
  let body: Answer<Path> | null;
  try {
    body = (await read(path.replace("{slug}", encodeURIComponent(slug)), locale)) as typeof body;
  } catch {
    return {}; // the API is down: not the visitor's mistake, so no 404
  }
  // Outside the try: notFound() works by throwing
  if (!body) notFound();
  const found = name(body);
  return found ? { title: `${found} · Dukan` } : {};
}
