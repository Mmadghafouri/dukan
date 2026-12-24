"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useHydrated } from "@/lib/use-hydrated";
import { useMe } from "./use-me";

/**
 * Sends signed-out visitors to Sign in, with `next` pointing back here. While it is not yet known
 * who is signed in (always, on the server) the page renders: its queries wait for the account and
 * show skeletons, and Next.js can check the page opens instantly (an empty render can't be checked).
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { data: me, isPending } = useMe();
  const pathname = usePathname();
  const router = useRouter();
  const hydrated = useHydrated();
  const signedOut = hydrated && !isPending && !me;

  useEffect(() => {
    if (signedOut) router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  return signedOut ? null : children;
}
