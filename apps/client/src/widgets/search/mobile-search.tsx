"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { SearchPanel } from "./search-panel";
import { Searched } from "./searched";
import { useSearchBox } from "./use-search-box";

/** The search pill of the mobile headers; it opens the search screen (M-Search, M-Search-Typing). */
export function MobileSearch({ className }: { className?: string }) {
  return <Searched>{(q) => <Box searched={q} className={className} />}</Searched>;
}

function Box({ searched, className }: { searched: string; className?: string }) {
  const t = useTranslations("Search");
  const input = useRef<HTMLInputElement>(null);
  const { text, setText, open, setOpen, panel, onSubmit, onKeyDown } = useSearchBox(searched);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className={cn(
          "flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 overflow-hidden rounded-lg bg-surface px-3.5 text-[13.5px] whitespace-nowrap text-text-label",
          className,
        )}
      >
        <Search className="size-4.5 flex-none text-ink" strokeWidth={1.8} aria-hidden />
        <span className={cn("truncate", searched && "text-ink")}>
          {searched || t("placeholder")}
        </span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Popup
          initialFocus={input}
          aria-label={t("label")}
          onKeyDown={onKeyDown}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-page pb-8 transition-[opacity,translate] duration-(--duration-base) ease-out outline-none data-ending-style:translate-y-2 data-ending-style:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0 md:hidden"
        >
          <form
            role="search"
            action="/search"
            onSubmit={onSubmit}
            className="sticky top-0 z-10 flex items-center gap-2 bg-page px-5 pt-4 pb-2"
          >
            <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[16px] bg-surface ps-3.5 pe-1.5 shadow-[inset_0_0_0_2px_var(--color-ink)]">
              <Search className="size-4.5 flex-none" strokeWidth={1.8} aria-hidden />
              {/* 16 px: iOS zooms the page into smaller text boxes */}
              <input
                ref={input}
                name="q"
                value={text}
                maxLength={100}
                autoComplete="off"
                enterKeyHint="search"
                aria-label={t("label")}
                placeholder={t("placeholder")}
                onChange={(e) => setText(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-base text-ellipsis text-ink outline-none placeholder:text-sm placeholder:text-text-label"
              />
              {text && (
                <button
                  type="button"
                  aria-label={t("clear")}
                  onClick={() => {
                    setText("");
                    input.current?.focus();
                  }}
                  className="flex size-9 flex-none items-center justify-center rounded-full bg-soft"
                >
                  <X className="size-4" strokeWidth={2.2} aria-hidden />
                </button>
              )}
            </label>
            <Dialog.Close className="h-11 flex-none rounded-sm px-1 text-sm font-bold">
              {t("cancel")}
            </Dialog.Close>
          </form>
          <div className="px-5 pt-1">
            <SearchPanel {...panel} />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
