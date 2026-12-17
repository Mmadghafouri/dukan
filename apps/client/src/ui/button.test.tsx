import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Button } from "./button";

afterEach(cleanup);

test("renders a non-submitting button that calls onClick", () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Add to cart</Button>);
  const button = screen.getByRole("button", { name: "Add to cart" });
  expect(button.getAttribute("type")).toBe("button");
  fireEvent.click(button);
  expect(onClick).toHaveBeenCalledOnce();
});
