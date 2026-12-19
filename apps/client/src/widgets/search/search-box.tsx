"use client";

import { Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { SearchPanel } from "./search-panel";
import { Searched } from "./searched";
import { useSearchBox } from "./use-search-box";

// The header's search with its grouped dropdown (Home states · Search, empty and typing).
// Arrow keys move real focus through the panel's links, so each one is read and opened as a link.
export function SearchBox() {
  return <Searched>{(q) => <Box searched={q} />}</Searched>;
}

function Box({ searched }: { searched: string }) {
  const t = useTranslations("Search");
  const input = useRef<HTMLInputElement>(null);
  const { text, setText, open, setOpen, panel, onSubmit, onKeyDown } = useSearchBox(searched);

  return (
    <form
      role="search"
      action="/search"
      onSubmit={onSubmit}
      onKeyDown={(e) => {
        onKeyDown(e);
        if (e.key === "Escape" && open) {
          input.current?.focus();
          setOpen(false);
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      className="relative min-w-0 flex-[1_1_15rem]"
    >
      <label
        className={cn(
          "flex h-11.5 cursor-text items-center gap-2.5 rounded-md bg-soft px-4 transition-[background-color,box-shadow] duration-(--duration-fast) focus-within:bg-surface focus-within:shadow-[0_0_0_2px_var(--color-brand)]",
          open && "bg-surface shadow-[0_0_0_2px_var(--color-brand)]",
        )}
      >
        <Search className="size-4.5 flex-none text-text-label" strokeWidth={2} aria-hidden />
        <input
          ref={input}
          name="q"
          value={text}
          maxLength={100}
          autoComplete="off"
          enterKeyHint="search"
          aria-label={t("label")}
          aria-expanded={open}
          aria-controls="search-panel"
          role="combobox"
          aria-haspopup="dialog"
          placeholder={t("placeholder")}
          onFocus={(e) => {
            // Esc returns focus here from the panel and must not open it again
            if (!e.currentTarget.form?.contains(e.relatedTarget)) setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-ellipsis text-ink outline-none placeholder:text-text-label"
        />
        {open && (
          <kbd aria-hidden className="font-sans text-xs text-text-label">
            {t("esc")}
          </kbd>
        )}
      </label>
      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            {/* Under the header's own content (its z-50 layer), over the page */}
            <div
              aria-hidden
              onClick={() => setOpen(false)}
              className="fixed inset-0 -z-10 bg-ink/28"
            />
            <div
              id="search-panel"
              role="dialog"
              aria-label={t("label")}
              tabIndex={-1}
              className="@container absolute start-0 top-full z-10 mt-2.5 max-h-[calc(100dvh-9rem)] w-190 max-w-full overflow-y-auto rounded-xl border border-line-card bg-surface shadow-float outline-none focus-visible:shadow-float"
            >
              <SearchPanel {...panel} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
