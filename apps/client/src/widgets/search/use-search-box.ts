"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useRememberSearch } from "@/modules/search/use-search";
import { searchPath } from "./search-panel";

/**
 * The state and keys shared by the desktop box and the mobile search screen. They start with the
 * words of the open search, and follow them.
 */
export function useSearchBox(searched: string) {
  const router = useRouter();
  const remember = useRememberSearch();
  const [text, setText] = useState(searched);
  const [last, setLast] = useState(searched);
  if (searched !== last) {
    setLast(searched);
    setText(searched);
  }
  const [open, setOpen] = useState(false);
  const words = text.trim();

  return {
    text,
    setText,
    open,
    setOpen,
    panel: {
      words,
      onNavigate: () => setOpen(false),
      onSearch: (q: string) => {
        remember(q);
        setText(q);
        setOpen(false);
      },
    },
    onSubmit: (e: React.FormEvent) => {
      e.preventDefault();
      if (!words) return;
      remember(words);
      setOpen(false);
      router.push(searchPath(words));
    },
    /** Up and down move between the text box and the rows of the panel. */
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("input, [data-row]")];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      stops[(at + (e.key === "ArrowDown" ? 1 : -1) + stops.length) % stops.length]?.focus();
    },
  };
}
