import { Schema, type InferSchemaType } from "mongoose";
import { LOCALES, type Locale } from "../modules/users/user.model.js";
import { fillTranslations } from "./translate.js";

// Required only in the language it was written in; the others may wait for translation.
const text = (locale: Locale) => ({
  type: String,
  trim: true,
  required: function (this: { source?: Locale }) {
    return this.source === locale;
  },
});

/** Text in four languages: `source` is the one it was written in, `edited` the hand-fixed ones. */
export const translatedSchema = new Schema(
  {
    en: text("en"),
    fa: text("fa"),
    ar: text("ar"),
    ckb: text("ckb"),
    source: { type: String, enum: LOCALES, default: "en" as const },
    edited: { type: [{ type: String, enum: LOCALES }], default: [] },
  },
  { _id: false },
);

/**
 * When the text in its source language is saved new or changed, the other languages are translated
 * from it, except those fixed by hand (`edited`) and those given in the same save (the seed's;
 * a new document counts every language as changed, so an empty one is still translated).
 * Routes must save documents for this to run; updateOne skips it. A route that saves an editor's
 * fix in another language adds that language to `edited`.
 */
translatedSchema.pre("save", async function () {
  const source = this.source ?? "en";
  if (!this.isModified(source)) return;
  const targets = LOCALES.filter(
    (l) => l !== source && !this.edited.includes(l) && !(this[l] && this.isModified(l)),
  );
  await fillTranslations(this as unknown as Parameters<typeof fillTranslations>[0], targets);
});

export type Translated = InferSchemaType<typeof translatedSchema>;

/** The text in this language, else in English, else as it was written. */
export function inLocale(
  field: Partial<Record<Locale, string | null>> & { source?: Locale | null },
  locale: Locale,
): string {
  return field[locale] || field.en || field[field.source ?? "en"] || "";
}
