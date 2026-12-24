"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { useMe } from "@/modules/auth/use-me";

/** Sends a signed-in account that is not a Super-admin to its account. */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe();
  const router = useRouter();
  const notAdmin = !!me && !me.roles.includes("superadmin");

  useEffect(() => {
    if (notAdmin) router.replace("/account");
  }, [notAdmin, router]);

  return notAdmin ? null : children;
}
