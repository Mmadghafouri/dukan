import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test } from "vitest";
import messages from "@/i18n/messages/en.json";
import type { components } from "@/lib/api-types";
import { useTranslate } from "./use-translate";

afterEach(cleanup);

function Post({ translation }: { translation?: components["schemas"]["Translation"] }) {
  const { translated, control } = useTranslate(translation);
  return (
    <>
      <p>{translated?.text ?? "آیا شارژر دارد؟"}</p>
      {control}
    </>
  );
}

const renderPost = (translation?: components["schemas"]["Translation"]) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <Post translation={translation} />
    </NextIntlClientProvider>,
  );

test("a post in another language shows translated, says so, and can show the original", () => {
  renderPost({ text: "Does it come with a charger?", from: "fa" });
  expect(screen.getByText("Does it come with a charger?")).toBeTruthy();
  expect(screen.getByText(/Translated from Persian/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show original" }));
  expect(screen.getByText("آیا شارژر دارد؟")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show translation" }));
  expect(screen.getByText("Does it come with a charger?")).toBeTruthy();
});

test("a post in the page's language shows as written, with no line", () => {
  renderPost();
  expect(screen.getByText("آیا شارژر دارد؟")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});
