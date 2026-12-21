import type { Metadata } from "next";
import { cacheLife } from "next/cache";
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
    cacheLife("minutes"); // it may be published soon
    return null;
  }
  if (!res.ok) throw new Error(`GET ${path} answered ${res.status}`);
  return res.json();
}

/** "Nova X12 Pro · Dukan" in the browser tab. The plain store name stays when the API has no answer. */
export async function pageTitle<Path extends keyof paths>(
  path: Path,
  locale: string,
  name: (body: Answer<Path>) => string | undefined,
  slug = "",
): Promise<Metadata> {
  if (!hasLocale(routing.locales, locale)) return {};
  try {
    const url = path.replace("{slug}", encodeURIComponent(slug));
    const body = (await read(url, locale)) as Answer<Path> | null;
    const found = body && name(body);
    return found ? { title: `${found} · Dukan` } : {};
  } catch {
    return {};
  }
}
