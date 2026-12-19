import type { PipelineStage, Types } from "mongoose";
import { LOCALES, type Locale } from "../users/user.model.js";

/** The name of the Atlas Search index on every searched collection. */
export const SEARCH_INDEX = "default";

// Each right-to-left analyzer also turns its digits into Latin ones and unifies letter forms.
const ANALYZERS: Record<Locale, string> = {
  en: "lucene.standard",
  fa: "lucene.persian",
  ar: "lucene.arabic",
  ckb: "lucene.sorani",
};

const searched = (analyzer: string) => [
  { type: "string", analyzer },
  { type: "autocomplete", analyzer },
];

/** Products: the title in every language, and the ids of the brand and the category. */
export const productIndex = {
  mappings: {
    dynamic: false,
    fields: {
      title: {
        type: "document",
        fields: Object.fromEntries(LOCALES.map((l) => [l, searched(ANALYZERS[l])])),
      },
      brand: { type: "objectId" },
      category: { type: "objectId" },
    },
  },
};

/** Stores, whose name is the same in every language. */
export const storeIndex = {
  mappings: { dynamic: false, fields: { name: searched(ANALYZERS.en) } },
};

/** The words of a query, lower case and with Persian and Arabic digits as Latin ones. */
export const searchWords = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/** Every word is in the field; the last one may be unfinished. Fuzzy allows a typo in each word. */
function wordClauses(words: string[], path: string, fuzzy: boolean) {
  const text = (list: string[]) => ({
    text: {
      path,
      query: list.join(" "),
      matchCriteria: "all",
      ...(fuzzy && { fuzzy: { maxEdits: 1, prefixLength: 1 } }),
    },
  });
  const last = { autocomplete: { path, query: words.at(-1)! } };
  const before = words.slice(0, -1);
  return [text(words), before.length ? { compound: { must: [text(before), last] } } : last];
}

/** Best match first. Give it at least one word. */
export const storePipeline = (words: string[], fuzzy: boolean): PipelineStage[] => [
  {
    $search: {
      index: SEARCH_INDEX,
      compound: { should: wordClauses(words, "name", fuzzy), minimumShouldMatch: 1 },
    },
  },
  { $project: { _id: 1 } },
];

/** Live products by title in any language, then those of the brands and categories found. */
export function productPipeline(
  words: string[],
  fuzzy: boolean,
  brands: Types.ObjectId[],
  categories: Types.ObjectId[],
): PipelineStage[] {
  const oneOf = (path: string, value: Types.ObjectId[]) =>
    value.length ? [{ in: { path, value, score: { constant: { value: 0.1 } } } }] : [];
  return [
    {
      $search: {
        index: SEARCH_INDEX,
        compound: {
          should: [
            ...LOCALES.flatMap((locale) => wordClauses(words, `title.${locale}`, fuzzy)),
            ...oneOf("brand", brands),
            ...oneOf("category", categories),
          ],
          minimumShouldMatch: 1,
        },
      },
    },
    { $match: { status: "live" } },
    { $project: { _id: 1 } },
  ];
}
