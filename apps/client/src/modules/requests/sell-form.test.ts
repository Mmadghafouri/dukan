import { expect, test } from "vitest";
import { problems } from "./sell-form";

const file = new File(["x"], "a.png", { type: "image/png" });
const full = {
  name: "Hassan Mobile",
  description: "New and used phones from Baghdad, tested.",
  categories: ["phones"],
  condition: "both" as const,
  startingSize: "21-100" as const,
  email: "ali.h@example.com",
  phone: "+964 770 555 0142",
  country: "IQ" as const,
  city: "Baghdad",
  agree: true,
};
const files = { logo: file };

test("a complete form has nothing missing", () => {
  expect(problems(full, files)).toEqual([]);
});

test("lists each missing item with its part, in form order", () => {
  const missing = problems({ ...full, name: "Ab", categories: [], phone: "123", agree: false }, {});
  expect(missing).toEqual([
    { part: "store", key: "name" },
    { part: "store", key: "logo" },
    { part: "sell", key: "categories" },
    { part: "contact", key: "phone" },
    { part: "contact", key: "agree" },
  ]);
});
