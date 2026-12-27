"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Opens every new page at its top. Next.js only scrolls to the new page's own content, which on
 * pages under a menu (the mobile Account tab) lands mid-page. Back and forward keep their spot, a
 * link to a #section keeps its jump, and filter changes (same path, or a data-keep-scroll link)
 * do not scroll.
 */
export function ScrollTop() {
  const pathname = usePathname();
  const first = useRef(true);
  const keep = useRef(false);

  useEffect(() => {
    // Back and forward, or a link that asks to stay put (scroll={false} with data-keep-scroll)
    const onPop = () => {
      keep.current = true;
    };
    const onClick = (e: MouseEvent) => {
      keep.current = !!(e.target as Element | null)?.closest?.("a[data-keep-scroll]");
    };
    addEventListener("popstate", onPop);
    addEventListener("click", onClick, true);
    return () => {
      removeEventListener("popstate", onPop);
      removeEventListener("click", onClick, true);
    };
  }, []);

  // Layout effect: after Next.js's own scroll and before paint, so the page never shows mid-way
  useLayoutEffect(() => {
    // The first load keeps the browser's own position (a reload)
    if (first.current) {
      first.current = false;
      return;
    }
    if (keep.current) {
      keep.current = false;
      return;
    }
    if (!location.hash) scrollTo(0, 0);
  }, [pathname]);

  return null;
}
