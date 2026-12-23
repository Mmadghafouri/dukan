import { LOCALES, type Locale } from "../modules/users/user.model.js";
import { env } from "./env.js";
import { countUsage } from "./usage.js";

// DeepL's language codes; English as a target must name a variant.
const SOURCE: Record<Locale, string> = { en: "EN", fa: "FA", ar: "AR", ckb: "CKB" };
const TARGET: Record<Locale, string> = { en: "EN-US", fa: "FA", ar: "AR", ckb: "CKB" };

/** Translates the texts with DeepL. Throws when it answers with an error. */
export async function translateTexts(texts: string[], from: Locale, to: Locale) {
  const key = env.DEEPL_API_KEY!;
  // Free keys end in :fx and have their own address.
  const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
  const res = await fetch(`https://${host}/v2/translate`, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: texts, source_lang: SOURCE[from], target_lang: TARGET[to] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`DeepL answered ${res.status}`);
  countUsage("deepl", texts.join("").length);
  const body = (await res.json()) as { translations: { text: string }[] };
  return body.translations.map((t) => t.text);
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
