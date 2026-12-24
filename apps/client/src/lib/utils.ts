import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Keeps a Latin name's closing punctuation beside it on right-to-left pages: in "هدفون Marshall
 * Monitor III A.N.C." the last "." would otherwise jump to the far left (QA N5). An invisible
 * left-to-right mark after it ties it to the Latin letters; on left-to-right pages it does nothing.
 */
export const keepLatinEnd = (text: string) =>
  text.replace(/([A-Za-z0-9][^\p{L}\p{N}]*[^\p{L}\p{N}\s])$/u, "$1\u200E");
