import { model, Schema, Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Product } from "../modules/catalog/product.model.js";
import { useTestDb } from "../test/db.js";
import { env } from "./env.js";
import { retranslate, translateTexts } from "./translate.js";
import { translatedSchema } from "./translated.js";

useTestDb();

const Note = model("TranslateTestNote", new Schema({ text: translatedSchema }));

// DeepL stand-in: "Good phone" to FA comes back as "[FA] Good phone"
const deepl = vi.fn(async (_url: string, init: RequestInit) => {
  const { text, target_lang } = JSON.parse(init.body as string);
  return Response.json({
    translations: text.map((t: string) => ({ text: `[${target_lang}] ${t}` })),
  });
});
const sent = () =>
  deepl.mock.calls.map(([url, init]) => {
    const body = JSON.parse(init.body as string);
    return `${new URL(url).host} ${body.source_lang}>${body.target_lang} ${body.text}`;
  });

beforeEach(() => {
  env.DEEPL_API_KEY = "test-key:fx";
  deepl.mockClear();
  vi.stubGlobal("fetch", deepl);
});
afterEach(() => {
  env.DEEPL_API_KEY = undefined;
  vi.unstubAllGlobals();
});

describe("translation on save", () => {
  it("translates new text from its source language into the other three", async () => {
    const note = await Note.create({ text: { fa: "گوشی خوب", source: "fa" } });
    expect(note.text).toMatchObject({
      fa: "گوشی خوب",
      en: "[EN-US] گوشی خوب",
      ar: "[AR] گوشی خوب",
      ckb: "[CKB] گوشی خوب",
    });
    expect(sent()[0]).toBe("api-free.deepl.com FA>EN-US گوشی خوب");
  });

  it("keeps translations given in the same save, such as the seed's", async () => {
    await Note.create({ text: { en: "Phone", fa: "گوشی", ar: "هاتف", ckb: "مۆبایل" } });
    expect(deepl).not.toHaveBeenCalled();
  });

  it("translates a changed source again, but keeps languages fixed by hand", async () => {
    const note = await Note.create({ text: { en: "Good phone" } });
    note.text!.fa = "گوشی عالی";
    note.text!.edited.push("fa");
    await note.save();
    expect(deepl).toHaveBeenCalledTimes(3); // only the first save translated

    note.text!.en = "Great phone";
    await note.save();
    expect(note.text).toMatchObject({ fa: "گوشی عالی", ar: "[AR] Great phone" });

    await retranslate(note.text!, ["fa"]);
    await note.save();
    expect(note.text).toMatchObject({ fa: "[FA] Great phone", edited: [] });
  });

  it("fills a product's translated details but never its numbers", async () => {
    const product = await Product.create({
      title: { en: "X1", fa: "X1", ar: "X1", ckb: "X1" },
      slug: "x1",
      brand: new Types.ObjectId(),
      category: new Types.ObjectId(),
      createdBy: new Types.ObjectId(),
      values: { battery: 4700, body: { en: "Metal", source: "en", edited: [] } },
    });
    expect(product.values).toMatchObject({
      battery: 4700,
      body: { en: "Metal", fa: "[FA] Metal", ar: "[AR] Metal", ckb: "[CKB] Metal" },
    });
    expect(sent().every((s) => s.endsWith(" Metal"))).toBe(true);
  });

  it("keeps the text as written when DeepL fails or there is no key", async () => {
    deepl.mockResolvedValueOnce(new Response("", { status: 456 }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const failed = await Note.create({ text: { en: "Phone" } });
    expect(failed.text!.fa).toBeUndefined();
    expect(failed.text!.ar).toBe("[AR] Phone");

    env.DEEPL_API_KEY = undefined;
    deepl.mockClear();
    const offline = await Note.create({ text: { en: "Phone" } });
    expect(offline.text!.fa).toBeUndefined();
    expect(deepl).not.toHaveBeenCalled();
  });
});

// The live check: DEEPL_API_KEY=... pnpm vitest run src/lib/translate.test.ts
describe.skipIf(!process.env.DEEPL_API_KEY)("DeepL itself", () => {
  it("translates English into Sorani Kurdish", async () => {
    vi.unstubAllGlobals();
    env.DEEPL_API_KEY = process.env.DEEPL_API_KEY;
    const [ckb] = await translateTexts(["The phone is in good condition."], "en", "ckb");
    expect(ckb).toMatch(/[\u0600-\u06FF]/);
  });
});
