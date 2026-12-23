"use client";

import { Heart, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import { getPathname, Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  type ListSummary,
  useChangeList,
  useCreateList,
  useList,
  useLists,
  useShareList,
  useToggleItem,
} from "@/modules/lists/use-lists";
import { Button, buttonVariants } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { notify } from "@/ui/toaster";
import { ListItems } from "./list-items";

const card = "rounded-2xl border border-line-card bg-surface max-md:rounded-3xl max-md:border-0";
const enter = { duration: 0.2, ease: "easeOut" } as const;

/** The buyer's lists as chips over the open list's products (A v2 · Favorite lists, M-Lists). */
export function ListsView() {
  const t = useTranslations("Lists");
  const locale = useLocale() as Locale;
  const { data: lists } = useLists();
  const [picked, setPicked] = useState<string>();
  const [newOpen, setNewOpen] = useState(false);
  // A deleted list falls back to Favorites
  const current = lists?.find((l) => l.id === picked) ?? lists?.[0];
  const n = (value: number) => formatNumber(value, locale);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-baseline">
        <div className="max-md:flex max-md:w-full max-md:items-baseline max-md:justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px] max-md:leading-7">
            {t("title")}
          </h1>
          <p className="mt-1.5 text-sm text-text-label max-md:mt-0 max-md:text-[12.5px] max-md:tabular-nums">
            <span className="max-md:hidden">{t("subtitle")}</span>
            {current && (
              <span className="md:hidden">
                {t("items", { count: current.count, n: n(current.count) })}
              </span>
            )}
          </p>
        </div>
        <Button className="max-md:hidden" onClick={() => setNewOpen(!newOpen)}>
          <Plus className="size-4" strokeWidth={2.4} aria-hidden />
          {t("newList")}
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <nav
          aria-label={t("yourLists")}
          className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5"
        >
          {lists
            ? lists.map((l) => (
                <Chip
                  key={l.id}
                  pressed={l.id === current?.id}
                  onClick={() => setPicked(l.id)}
                  count={n(l.count)}
                  className="h-10 px-3.5 text-sm max-md:h-10"
                >
                  {l.name}
                </Chip>
              ))
            : Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-28 rounded-full" />
              ))}
          <Chip
            pressed={false}
            onClick={() => setNewOpen(!newOpen)}
            className="h-10 px-3.5 text-sm md:hidden"
          >
            <Plus className="size-4" strokeWidth={2.2} aria-hidden />
            {t("newList")}
          </Chip>
        </nav>

        <AnimatePresence initial={false}>
          {newOpen && (
            <NewList
              onDone={(id) => {
                setNewOpen(false);
                if (id) setPicked(id);
              }}
            />
          )}
        </AnimatePresence>

        {current ? (
          <OpenList key={current.id} list={current} />
        ) : (
          <Skeleton className="h-120 rounded-2xl max-md:rounded-3xl" />
        )}
      </div>
    </>
  );
}

function NewList({ onDone }: { onDone: (id?: string) => void }) {
  const t = useTranslations("Lists");
  const create = useCreateList();
  const [name, setName] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || create.isPending) return;
    create.mutate(
      { name: name.trim() },
      {
        onSuccess: (id) => {
          notify.success(t("created", { name: name.trim() }));
          onDone(id);
        },
        onError: () => notify.error(t("failed")),
      },
    );
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={enter}
      className="overflow-hidden"
    >
      <div className={cn(card, "flex flex-wrap items-end gap-2.5 px-4 py-3.5")}>
        <label className="flex max-w-105 min-w-0 flex-[1_1_17rem] flex-col gap-1.5 text-[12.5px] font-semibold text-text-body">
          {t("newListName")}
          <Input
            autoFocus
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("namePlaceholder")}
            className="font-normal"
          />
        </label>
        <div className="grid grid-cols-2 gap-2 max-md:w-full md:flex">
          <Button type="submit" size="44" aria-busy={create.isPending}>
            {t("create")}
          </Button>
          <Button variant="white" size="44" onClick={() => onDone()} className="max-md:bg-soft">
            {t("cancel")}
          </Button>
        </div>
      </div>
    </motion.form>
  );
}

function OpenList({ list }: { list: ListSummary }) {
  const t = useTranslations("Lists");
  const locale = useLocale() as Locale;
  const { data: detail, isPending } = useList(list.id);
  const toggle = useToggleItem();
  const change = useChangeList();
  const share = useShareList();
  const [panel, setPanel] = useState<"share" | "delete" | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const token = detail?.shareToken ?? list.shareToken;
  const link =
    token && typeof window !== "undefined"
      ? window.location.origin + getPathname({ href: `/l/${token}`, locale })
      : "";

  function openShare() {
    setPanel(panel === "share" ? null : "share");
    if (!token && !share.isPending)
      share.mutate(list.id, { onError: () => notify.error(t("failed")) });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      notify.success(t("copied"));
    } catch {
      notify.error(t("notCopied"));
    }
  }

  function saveName(e: React.FormEvent) {
    e.preventDefault();
    const name = renaming?.trim();
    if (!name || name === list.name) return setRenaming(null);
    change.mutate(
      { id: list.id, name },
      { onSuccess: () => setRenaming(null), onError: () => notify.error(t("failed")) },
    );
  }

  function remove() {
    change.mutate(
      { id: list.id },
      {
        onSuccess: () => notify.success(t("deleted", { name: list.name })),
        onError: () => notify.error(t("failed")),
      },
    );
  }

  const action =
    "max-md:h-11 max-md:flex-1 max-md:border-transparent max-md:bg-surface max-md:text-[13.5px]";

  return (
    <div className={cn(card, "flex min-w-0 flex-col gap-4 p-5 max-md:contents")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {renaming === null ? (
          <div className="max-md:hidden">
            <h2 className="text-lg font-extrabold">{list.name}</h2>
            <span className="text-[12.5px] text-text-label">
              {t("changesSince", {
                items: t("items", { count: list.count, n: formatNumber(list.count, locale) }),
              })}
            </span>
          </div>
        ) : (
          <form onSubmit={saveName} className="flex max-w-105 flex-1 items-center gap-2">
            <Input
              autoFocus
              aria-label={t("listName")}
              value={renaming}
              maxLength={40}
              onChange={(e) => setRenaming(e.target.value)}
              className="max-md:border-transparent"
            />
            <Button type="submit" size="44" aria-busy={change.isPending}>
              {t("save")}
            </Button>
          </form>
        )}
        {renaming === null && (
          <div className="flex gap-2 max-md:w-full">
            <Button
              variant="white"
              size="44"
              aria-expanded={panel === "share"}
              onClick={openShare}
              className={action}
            >
              <Link2 className="size-4" strokeWidth={1.8} aria-hidden />
              {t("share")}
            </Button>
            {!list.isDefault && (
              <>
                <Button
                  variant="white"
                  size="44"
                  onClick={() => setRenaming(list.name)}
                  className={action}
                >
                  <Pencil className="size-4" strokeWidth={1.8} aria-hidden />
                  {t("rename")}
                </Button>
                <Button
                  variant="white"
                  size="44"
                  aria-label={t("delete")}
                  aria-expanded={panel === "delete"}
                  onClick={() => setPanel(panel === "delete" ? null : "delete")}
                  className={cn(action, "px-3 text-brand-deep max-md:flex-none max-md:px-3.5")}
                >
                  <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <AnimatePresence initial={false} mode="wait">
        {panel === "share" && (
          <motion.div
            key="share"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={enter}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2.5 rounded-[12px] bg-page p-3.5 max-md:rounded-[20px] max-md:bg-surface">
              <span className="text-[13px] text-text-body">{t("shareText")}</span>
              <div className="flex gap-2">
                <Input
                  readOnly
                  aria-label={t("privateLink")}
                  value={link}
                  dir="ltr"
                  className="bg-surface max-md:bg-page"
                  onFocus={(e) => e.target.select()}
                />
                <Button variant="white" size="44" onClick={copy} disabled={!link}>
                  {t("copy")}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
        {panel === "delete" && (
          <motion.div
            key="delete"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={enter}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-error-border bg-error-confirm p-3.5 max-md:rounded-[20px]">
              <span className="text-[13.5px]">
                <b>{t("deleteQ", { name: list.name })}</b> {t("deleteText")}
              </span>
              <span className="grid grid-cols-2 gap-2 max-md:w-full md:flex">
                <Button size="44" onClick={remove} aria-busy={change.isPending}>
                  {t("deleteList")}
                </Button>
                <Button variant="white" size="44" onClick={() => setPanel(null)}>
                  {t("keep")}
                </Button>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isPending ? (
        <div className="grid grid-cols-2 gap-3.5 max-md:gap-2.5 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="aspect-3/5 rounded-lg max-md:rounded-[20px]" />
          ))}
        </div>
      ) : detail?.items.length ? (
        <ListItems
          items={detail.items}
          onRemove={(product) =>
            toggle.mutate(
              { list: list.id, product, on: false },
              { onError: () => notify.error(t("failed")) },
            )
          }
        />
      ) : (
        <EmptyState
          icon={<Heart aria-hidden />}
          title={t("empty")}
          text={t("emptyText")}
          className="md:border-0"
          action={
            <Link href="/search" className={buttonVariants({ variant: "white" })}>
              {t("browse")}
            </Link>
          }
        />
      )}
    </div>
  );
}
