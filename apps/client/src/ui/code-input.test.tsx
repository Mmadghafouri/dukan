import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { CodeInput, toLatinDigits } from "./code-input";

afterEach(cleanup);

test("turns Persian and Arabic-Indic digits into 0-9 and drops the rest", () => {
  expect(toLatinDigits("۱۲۳٤٥٦")).toBe("123456");
  expect(toLatinDigits("12 a-3")).toBe("123");
});

function Harness() {
  const [code, setCode] = useState("");
  return (
    <>
      <CodeInput value={code} onChange={setCode} label={(i) => `Digit ${i}`} />
      <output>{code}</output>
    </>
  );
}

test("typing moves to the next box, pasting fills them all, clearing removes a digit", () => {
  render(<Harness />);
  const box = (i: number) => screen.getByLabelText(`Digit ${i}`);
  fireEvent.change(box(1), { target: { value: "4" } });
  expect(document.activeElement).toBe(box(2));
  fireEvent.change(box(2), { target: { value: "۷۸۹۰۱۲۳" } });
  expect(screen.getByRole("status").textContent).toBe("478901");
  fireEvent.change(box(3), { target: { value: "" } });
  expect(screen.getByRole("status").textContent).toBe("47901");
});
