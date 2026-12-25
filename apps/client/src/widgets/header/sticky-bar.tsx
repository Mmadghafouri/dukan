"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The desktop header's main row, which stays at the top while the page scrolls; it gains a
 * shadow once it is stuck, so it reads as floating over the page. On a page with sticky section
 * links (a product page) it scrolls away instead, so the links take the top.
 */
export function StickyBar({ children }: { children: React.ReactNode }) {
  const above = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry!.isIntersecting));
    observer.observe(above.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div ref={above} aria-hidden />
      <header
        className={cn(
          // Above the categories row it scrolls over (z-49) and the dimmed page (z-40); level with
          // dialogs and sheets (z-50), which open later in the page and so cover it
          "sticky top-0 z-50 bg-surface transition-shadow duration-(--duration-base)",
          stuck && "shadow-[0_1px_0_var(--color-line-card),0_6px_16px_-8px_rgb(15_17_21/0.18)]",
          "[body:has([data-sticky-links])_&]:relative [body:has([data-sticky-links])_&]:shadow-none",
        )}
      >
        {children}
      </header>
    </>
  );
}
