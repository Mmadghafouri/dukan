"use client";

import { useSyncExternalStore } from "react";

const noChange = () => () => {};

/**
 * False on the server and while this part of the page hydrates, then true. A Suspense boundary can
 * hydrate after another part has already loaded the account or its data into the query cache; parts
 * that show that data must still start from the server's render, or React reports a mismatch.
 */
export function useHydrated() {
  return useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );
}
