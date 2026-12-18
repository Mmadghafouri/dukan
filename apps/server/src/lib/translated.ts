import { Schema, type InferSchemaType } from "mongoose";
import { LOCALES, type Locale } from "../modules/users/user.model.js";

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

export type Translated = InferSchemaType<typeof translatedSchema>;

/** The text in this language, else in English, else as it was written. */
export function inLocale(
  field: Partial<Record<Locale, string | null>> & { source?: Locale | null },
  locale: Locale,
): string {
  return field[locale] || field.en || field[field.source ?? "en"] || "";
}
