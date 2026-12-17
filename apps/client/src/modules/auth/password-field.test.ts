import { expect, test } from "vitest";
import { passwordScore } from "./password-field";

test("scores passwords like the Sign in frame's four bars", () => {
  expect(passwordScore("")).toBe(0);
  expect(passwordScore("short")).toBe(1);
  expect(passwordScore("longenough")).toBe(2);
  expect(passwordScore("longenough1")).toBe(3);
  expect(passwordScore("Longenough1!")).toBe(4);
});
