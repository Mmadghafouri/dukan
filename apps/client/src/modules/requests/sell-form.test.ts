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
  idType: "national_id" as const,
  idNumber: "A12345678",
  holder: "Ali Hassan",
  bank: "rafidain",
  iban: "IQ98 NBIQ 8501 2345 6789 012",
  agree: true,
};
const files = { logo: file, idFront: file, idBack: file };

test("a complete form has nothing missing", () => {
  expect(problems(full, files)).toEqual([]);
});

test("lists each missing item with its part, in form order", () => {
  const missing = problems(
    { ...full, name: "Ab", categories: [], phone: "123", iban: "DE89 3704", agree: false },
    { logo: file, idFront: file },
  );
  expect(missing).toEqual([
    { part: "store", key: "name" },
    { part: "sell", key: "categories" },
    { part: "contact", key: "phone" },
    { part: "identity", key: "idFiles" },
    { part: "payouts", key: "iban" },
    { part: "payouts", key: "agree" },
  ]);
});
