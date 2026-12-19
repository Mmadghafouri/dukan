"use client";

import { useSyncExternalStore } from "react";

// Tailwind's `lg`
const large = () => window.matchMedia("(min-width: 64rem)");

function subscribe(onChange: () => void) {
  const query = large();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Under `lg`, for what CSS cannot switch, such as which data to load. False on the server. */
export const useSmallScreen = () =>
  useSyncExternalStore(
    subscribe,
    () => !large().matches,
    () => false,
  );
