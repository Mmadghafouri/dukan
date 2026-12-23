import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, test, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { api } from "@/lib/api";
import { useProfile, type Profile } from "@/modules/auth/use-profile";
import { ProfileCard } from "./profile-card";

vi.mock("@/lib/api", () => ({ api: { GET: vi.fn(), PATCH: vi.fn(), POST: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/account/profile",
  useRouter: () => ({ replace: vi.fn() }),
}));
const patch = vi.mocked(api.PATCH) as unknown as ReturnType<typeof vi.fn>;
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;

afterEach(cleanup);

const user: Profile["user"] = {
  id: "1",
  name: "Sara Karimi",
  email: "sara@example.com",
  emailVerified: true,
  roles: ["user"],
  locale: "en",
  avatarUrl: null,
  createdAt: "2026-03-01T00:00:00.000Z",
};
const profile: Profile = { user, hasPassword: true, google: false, telegram: false };

function Harness() {
  const { profile, save } = useProfile();
  return profile ? <ProfileCard profile={profile} save={save} /> : null;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("a new email needs the current password, then its code", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["me"], user);
  client.setQueryData(["profile", "1"], profile);
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <Harness />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  expect(screen.queryByText("Verified")).not.toBeNull();

  type("Email", "new@example.com");
  press("Save changes");
  expect(screen.getByRole("alert").textContent).toBe("Enter your current password.");
  expect(patch).not.toHaveBeenCalled();

  const changed = { ...user, email: "new@example.com", emailVerified: false };
  patch.mockResolvedValueOnce({ data: { ...profile, user: changed } });
  type("Current password, to change your email", "correct horse");
  press("Save changes");
  await screen.findByText("Not confirmed");
  expect(patch).toHaveBeenCalledWith("/api/me", {
    body: {
      name: "Sara Karimi",
      locale: "en",
      email: "new@example.com",
      currentPassword: "correct horse",
    },
  });

  // The server already sent the code, so the boxes are there without asking for one
  post.mockResolvedValueOnce({ data: { user: { ...changed, emailVerified: true } } });
  type("Digit 1", "123456");
  press("Confirm email");
  await screen.findByText("Verified");
  expect(post).toHaveBeenCalledWith("/api/auth/email/verify", { body: { code: "123456" } });
});
