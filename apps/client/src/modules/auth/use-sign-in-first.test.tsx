import { renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useSignInFirst } from "./use-sign-in-first";

const push = vi.fn();
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/p/nova-x12-pro",
  useRouter: () => ({ push }),
}));
const me = vi.hoisted(() => ({ data: null as null | { id: string } }));
vi.mock("./use-me", () => ({ useMe: () => me }));

test("a visitor goes to Sign in and comes back to the same page, query included", () => {
  window.history.replaceState(null, "", "/p/nova-x12-pro?condition=used");
  const { result } = renderHook(() => useSignInFirst());
  expect(result.current()).toBe(false);
  expect(push).toHaveBeenCalledWith(
    `/signin?next=${encodeURIComponent("/p/nova-x12-pro?condition=used")}`,
  );
});

test("a signed-in user goes ahead", () => {
  me.data = { id: "u1" };
  const { result } = renderHook(() => useSignInFirst());
  expect(result.current()).toBe(true);
});
