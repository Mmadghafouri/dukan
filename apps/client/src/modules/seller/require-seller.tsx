"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { useMe } from "@/modules/auth/use-me";

/** Sends a signed-in account without the Seller role to the Become a seller form. */
export function RequireSeller({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe();
  const router = useRouter();
  const notSeller = !!me && !me.roles.includes("seller");

  useEffect(() => {
    if (notSeller) router.replace("/account/requests?sell=true");
  }, [notSeller, router]);

  return notSeller ? null : children;
}
