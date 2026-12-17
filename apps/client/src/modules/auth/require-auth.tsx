"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useMe } from "./use-me";

/** Sends signed-out visitors to Sign in, with `next` pointing back here. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { data: me, isPending } = useMe();
  const pathname = usePathname();
  const router = useRouter();
  const signedOut = !isPending && !me;

  useEffect(() => {
    if (signedOut) router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  return me ? children : null;
}
