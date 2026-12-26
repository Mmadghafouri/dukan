import type { Model, Types } from "mongoose";
import { z } from "zod";
import { env } from "../../lib/env.js";
import { translateDetect, writtenIn } from "../../lib/translate.js";
import { LOCALES, type Locale } from "../users/user.model.js";

/** What buyers wrote, in the reader's language; lists send it beside the original. */
export const translation = z
  .object({
    title: z.string().optional().meta({ description: "Reviews only" }),
    text: z.string(),
    pros: z.array(z.string()).optional().meta({ description: "Reviews only" }),
    cons: z.array(z.string()).optional().meta({ description: "Reviews only" }),
    from: z
      .enum(LOCALES)
      .nullable()
      .meta({ description: "The language it was written in; null when not one the site offers" }),
  })
  .meta({
    id: "Translation",
    description:
      "Sent when the original is in another language than the request's (Accept-Language) and a translation could be made",
  });
export type Translation = z.infer<typeof translation>;

type Words = { title: string; text: string; pros: string[]; cons: string[] };
type Saved =
  { title?: string | null; text?: string | null; pros?: string[]; cons?: string[] } | string;
// A lean read gives translations as an object, a full document as a Map
type Post = {
  _id: Types.ObjectId;
  text: string;
  title?: string | null;
  pros?: string[];
  cons?: string[];
  lang?: string | null;
  translations?: Map<string, Saved> | Record<string, Saved> | null;
};

const wordsOf = (p: Post): Words => ({
  title: p.title ?? "",
  text: p.text,
  pros: p.pros ?? [],
  cons: p.cons ?? [],
});
// A review sends DeepL its title, text, then each pro and con; questions and answers their text
const flatten = (w: Words, review: boolean) =>
  review ? [w.title, w.text, ...w.pros, ...w.cons] : [w.text];
function unflatten(w: Words, texts: string[], review: boolean): Words {
  if (!review) return { ...w, text: texts[0]! };
  const pros = texts.slice(2, 2 + w.pros.length);
  return { title: texts[0]!, text: texts[1]!, pros, cons: texts.slice(2 + pros.length) };
}
const view = (w: Words, from: Locale | null, review: boolean): Translation =>
  review ? { ...w, from } : { text: w.text, from };

/**
 * The posts not written in `to`, translated into it, by id. Saved translations are reused; the
 * rest go to DeepL in one call and are saved, so each text is translated once per language. A post
 * found to be in `to` after all only learns its language. Without a DeepL key, or when it fails,
 * the missing ones are left out and the page shows the originals.
 */
export async function readerTranslations(
  model: Model<never>,
  posts: Post[],
  to: Locale,
  review = false,
) {
  const out = new Map<string, Translation>();
  const missing: Post[] = [];
  for (const p of posts) {
    const lang = writtenIn(p.lang, p.text);
    if (lang === to) continue;
    const saved = p.translations instanceof Map ? p.translations.get(to) : p.translations?.[to];
    if (saved === undefined || saved === null) missing.push(p);
    else {
      const base = wordsOf(p);
      const w = typeof saved === "string" ? { text: saved } : saved;
      const words = {
        title: w.title ?? base.title,
        text: w.text ?? base.text,
        pros: w.pros ?? base.pros,
        cons: w.cons ?? base.cons,
      };
      out.set(String(p._id), view(words, lang ?? null, review));
    }
  }
  if (!missing.length || !env.DEEPL_API_KEY) return out;

  const sent = missing.map((p) => flatten(wordsOf(p), review));
  let results;
  try {
    results = await translateDetect(sent.flat(), to);
  } catch (error) {
    console.warn(`[translate] ${missing.length} posts to ${to} failed`, error);
    return out;
  }
  let at = 0;
  const writes = missing.map((p, i) => {
    const mine = results.slice(at, (at += sent[i]!.length));
    // The text's own language; for a review that is the body, the second item
    const from = mine[review ? 1 : 0]?.from ?? null;
    const lang = !p.lang && from ? { lang: from } : {};
    if (from === to) return { updateOne: { filter: { _id: p._id }, update: { $set: lang } } };
    const words = unflatten(
      wordsOf(p),
      mine.map((r) => r.text),
      review,
    );
    out.set(String(p._id), view(words, from, review));
    return {
      updateOne: {
        filter: { _id: p._id },
        update: { $set: { [`translations.${to}`]: review ? words : words.text, ...lang } },
      },
    };
  });
  await model.bulkWrite(writes as never);
  return out;
}
