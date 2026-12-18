import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { inLocale } from "../lib/translated.js";
import { readLocale } from "./i18n.js";

const title = { en: "Phone", fa: "گوشی موبایل" };
const app = express()
  .use(readLocale)
  .get(
    "/",
    (req, res) => void res.json({ locale: req.locale, title: inLocale(title, req.locale) }),
  );

const ask = async (language?: string) => {
  const req = request(app).get("/");
  return (await (language ? req.set("Accept-Language", language) : req)).body;
};

describe("request language", () => {
  it("returns the Persian value for a Persian request", async () => {
    expect(await ask("fa")).toEqual({ locale: "fa", title: "گوشی موبایل" });
    expect((await ask("fa-IR,en;q=0.5")).locale).toBe("fa");
  });

  it("falls back to English for a missing translation", async () => {
    expect(await ask("ckb")).toEqual({ locale: "ckb", title: "Phone" });
  });

  it("uses English for no language or one the store does not have", async () => {
    expect((await ask()).locale).toBe("en");
    expect((await ask("de")).locale).toBe("en");
  });

  it("falls back to the source text when there is no English yet", () => {
    expect(inLocale({ fa: "گوشی", source: "fa" }, "ar")).toBe("گوشی");
  });
});
