"use client";

import { motion } from "motion/react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

type State = "idle" | "loading" | "done";

/** True for a plain left click on a link to another page of this site. */
export function isPageLink(e: MouseEvent) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return false;
  // A link switched off for now (checkout while the cart saves) goes nowhere: no bar (QA N2)
  if (a.getAttribute("aria-disabled") === "true") return false;
  const url = new URL(a.href, location.href);
  return (
    url.origin === location.origin &&
    (url.pathname !== location.pathname || url.search !== location.search)
  );
}

/**
 * A thin red bar along the top while the next page loads (QA B7), so a click never looks ignored.
 * It starts on the click and finishes when the address changes; a quick page change finishes
 * before the bar fades in, so it never flashes.
 */
export function NavProgress() {
  const pathname = usePathname();
  const params = useSearchParams();
  const [state, setState] = useState<State>("idle");
  // The address changed: the page has arrived (state adjusted while rendering, not in an effect)
  const address = `${pathname}?${params}`;
  const [seen, setSeen] = useState(address);
  if (seen !== address) {
    setSeen(address);
    if (state === "loading") setState("done");
  }

  useEffect(() => {
    // Capture: Next.js's Link cancels the click's default before a bubbling listener would see it
    const onClick = (e: MouseEvent) => isPageLink(e) && setState("loading");
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (state !== "loading") return;
    // A link whose page never comes (an aborted or cancelled one) must not leave the bar up
    const timer = setTimeout(() => setState("done"), 10_000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <motion.div
      aria-hidden
      initial={false}
      animate={
        state === "loading"
          ? { width: "85%", opacity: 1 }
          : state === "done"
            ? { width: "100%", opacity: 0 }
            : { width: "0%", opacity: 0 }
      }
      transition={
        state === "loading"
          ? { width: { duration: 6, ease: [0.1, 0.7, 0.3, 1] }, opacity: { delay: 0.15 } }
          : { duration: state === "done" ? 0.3 : 0 }
      }
      onAnimationComplete={() => state === "done" && setState("idle")}
      className="pointer-events-none fixed start-0 top-0 z-100 h-0.75 rounded-e-full bg-brand"
    />
  );
}
