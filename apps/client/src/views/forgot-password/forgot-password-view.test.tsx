import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { api } from "@/lib/api";
import { ForgotPasswordView } from "./forgot-password-view";

vi.mock("@/lib/api", () => ({ api: { POST: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/widgets/header/language-menu", () => ({ LanguageMenu: () => null }));
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;

afterEach(cleanup);

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("a code the server refuses goes back to the code step, then a right one finishes", async () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ForgotPasswordView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  post.mockResolvedValueOnce({ response: { status: 204 } });
  type("Email", "sara@example.com");
  press("Send code");
  await screen.findByRole("heading", { name: "Enter the code" });

  type("Digit 1", "111111");
  press("Continue");
  type("New password", "correct horse");
  type("Repeat new password", "something else");
  press("Save new password");
  expect(screen.getByRole("alert").textContent).toBe("The two passwords do not match.");
  expect(post).toHaveBeenCalledTimes(1);

  post.mockResolvedValueOnce({ error: { error: { code: "wrong_code" } }, response: {} });
  type("Repeat new password", "correct horse");
  press("Save new password");
  await screen.findByRole("heading", { name: "Enter the code" });
  expect(screen.getByRole("alert").textContent).toContain("The code is wrong");

  post.mockResolvedValueOnce({ data: { user: { name: "Sara" } }, response: {} });
  type("Digit 1", "222222");
  press("Continue");
  press("Save new password"); // the passwords typed before are kept
  await screen.findByText("Password changed");
  expect(post).toHaveBeenLastCalledWith("/api/auth/password/reset", {
    body: { email: "sara@example.com", code: "222222", password: "correct horse" },
  });
  expect(client.getQueryData(["me"])).toEqual({ name: "Sara" });
});
