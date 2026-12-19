"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Passes on the words of the open search, or "" on other pages. The URL is only known in the
 * browser, so a prerendered page first shows the box empty.
 */
export function Searched({ children }: { children: (q: string) => React.ReactNode }) {
  return (
    <Suspense fallback={children("")}>
      <FromUrl>{children}</FromUrl>
    </Suspense>
  );
}

function FromUrl({ children }: { children: (q: string) => React.ReactNode }) {
  const params = useSearchParams();
  return children(usePathname() === "/search" ? (params.get("q") ?? "") : "");
}
