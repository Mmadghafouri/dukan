import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import type { Locale } from "@/i18n/routing";
import { useTranslate } from "./use-translate";

const api = vi.hoisted(() => ({ POST: vi.fn() }));
vi.mock("@/lib/api", () => ({ api }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function Post({ lang }: { lang?: Locale }) {
  const { translated, control } = useTranslate("question", "q1", lang);
  return (
    <>
      <p>{translated?.text ?? "آیا شارژر دارد؟"}</p>
      {control}
    </>
  );
}

const renderPost = (lang?: Locale) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <Post lang={lang} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

test("a post in another language translates on press and goes back to the original", async () => {
  api.POST.mockResolvedValue({ data: { text: "Does it come with a charger?", from: "fa" } });
  renderPost("fa");
  fireEvent.click(screen.getByRole("button", { name: "Translate" }));
  expect(await screen.findByText("Does it come with a charger?")).toBeTruthy();
  expect(screen.getByText("Translated from Persian")).toBeTruthy();
  expect(api.POST).toHaveBeenCalledWith("/api/translations", {
    body: { kind: "question", id: "q1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Show original" }));
  expect(screen.getByText("آیا شارژر دارد؟")).toBeTruthy();
});

test("a post already in the page's language has no Translate link", () => {
  renderPost("en");
  expect(screen.queryByRole("button", { name: "Translate" })).toBeNull();
});
