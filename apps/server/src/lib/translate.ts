import { LOCALES, type Locale } from "../modules/users/user.model.js";
import { env } from "./env.js";
import { countUsage } from "./usage.js";

// DeepL's language codes; English as a target must name a variant.
const SOURCE: Record<Locale, string> = { en: "EN", fa: "FA", ar: "AR", ckb: "CKB" };
const TARGET: Record<Locale, string> = { en: "EN-US", fa: "FA", ar: "AR", ckb: "CKB" };

/** Asks DeepL for the texts in `to`; without `from`, DeepL works out the language itself. */
async function deepl(texts: string[], to: Locale, from?: Locale) {
  const key = env.DEEPL_API_KEY!;
  // Free keys end in :fx and have their own address.
  const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
  const res = await fetch(`https://${host}/v2/translate`, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: texts,
      ...(from && { source_lang: SOURCE[from] }),
      target_lang: TARGET[to],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`DeepL answered ${res.status}`);
  countUsage("deepl", texts.join("").length);
  const body = (await res.json()) as {
    translations: { text: string; detected_source_language?: string }[];
  };
  return body.translations;
}

/** Translates the texts with DeepL. Throws when it answers with an error. */
export async function translateTexts(texts: string[], from: Locale, to: Locale) {
  return (await deepl(texts, to, from)).map((t) => t.text);
}

/**
 * Translates texts whose language is not known (what buyers write) and says which language DeepL
 * found, or null for one the site does not offer. Throws when DeepL answers with an error.
 */
export async function translateDetect(texts: string[], to: Locale) {
  const out = await deepl(texts, to);
  const found = out[0]?.detected_source_language?.toLowerCase();
  const from = LOCALES.find((l) => l === found) ?? null;
  return { texts: out.map((t) => t.text), from };
}

type Field = Partial<Record<Locale, string | null>> & {
  source?: Locale | null;
  edited?: Locale[];
};

/**
 * Writes the field's text, from its source language, into each of these languages. Without a
 * DeepL key, or when DeepL fails, they stay as they are: the page then shows English, else the
 * source (inLocale). Returns the languages it wrote.
 */
export async function fillTranslations(field: Field, targets: Locale[]) {
  const source = field.source ?? "en";
  const text = field[source];
  if (!env.DEEPL_API_KEY || !text || !targets.length) return [];
  const written: Locale[] = [];
  for (const to of targets.filter((l) => l !== source)) {
    try {
      [field[to]] = await translateTexts([text], source, to);
      written.push(to);
    } catch (error) {
      console.warn(`[translate] ${source} to ${to} failed`, error);
    }
  }
  return written;
}

/** The editor's Re-translate: drops their fixes in these languages and translates them again. */
export async function retranslate(field: Field, locales: readonly Locale[] = LOCALES) {
  field.edited = (field.edited ?? []).filter((l) => !locales.includes(l));
  return fillTranslations(field, [...locales]);
}

/**
 * The language a buyer's text is in: the one it was written on, else, for older texts, English
 * when it is in Latin letters. Unknown for Persian, Arabic and Kurdish ones, which share a script.
 */
export function writtenIn(lang: string | null | undefined, sample: string): Locale | undefined {
  const known = LOCALES.find((l) => l === lang);
  if (known) return known;
  return /\p{Script=Arabic}/u.test(sample) || !/\p{L}/u.test(sample) ? undefined : "en";
}
