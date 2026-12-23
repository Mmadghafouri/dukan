"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { useMe } from "./use-me";

/**
 * For actions that need an account (votes, lists, questions): gives a guard that sends a visitor
 * to Sign in, coming back to this page, and tells the caller to stop.
 */
export function useSignInFirst() {
  const { data: me } = useMe();
  const pathname = usePathname();
  const router = useRouter();
  return () => {
    if (me) return true;
    router.push(`/signin?next=${encodeURIComponent(pathname)}`);
    return false;
  };
}
