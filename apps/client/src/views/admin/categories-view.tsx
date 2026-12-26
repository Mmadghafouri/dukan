"use client";

import {
  ChevronRight,
  Headphones,
  House,
  Info,
  Laptop,
  Pencil,
  Plug,
  Plus,
  Smartphone,
  Trash2,
  Watch,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminBrand,
  type AdminCategory,
  fieldsOf,
  useAdminBrands,
  useAdminCategories,
  useAdminMutation,
  useAdminTypes,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Switch } from "@/ui/switch";
import { Tab, Tabs, TabsList, TabsPanel } from "@/ui/tabs";
import { notify } from "@/ui/toaster";
import { initials } from "@/widgets/seller-menu/seller-menu";
import { CatalogSections, PageHead, panel, th, useN } from "./admin-parts";

const LANGS = ["en", "fa", "ar", "ckb"] as const;
type Names = AdminCategory["name"];
// The menu icons the categories menu draws (lucide names)
const ICONS = [
  ["smartphone", Smartphone],
  ["laptop", Laptop],
  ["headphones", Headphones],
  ["watch", Watch],
  ["plug", Plug],
  ["house", House],
] as const;

/** The category tree with a four-language editor, and the brands (A2/M-Admin-Catalog). */
export function CategoriesView() {
  const t = useTranslations("Admin");
  const { data: categories } = useAdminCategories();
  const { data: brands } = useAdminBrands();
  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("catalog.categories")}
        sub={t("categories.sub")}
        note={t("categories.note")}
      />
      <CatalogSections />
      <Tabs defaultValue="categories" className="flex flex-col gap-5 max-md:gap-3">
        <TabsList aria-label={t("pages.catalog")}>
          <Tab value="categories">
            {t("categories.categories")}
            {categories && (
              <span className="font-medium text-text-label tabular-nums">
                <Count value={categories.length} />
              </span>
            )}
          </Tab>
          <Tab value="brands">
            {t("categories.brands")}
            {brands && (
              <span className="font-medium text-text-label tabular-nums">
                <Count value={brands.length} />
              </span>
            )}
          </Tab>
        </TabsList>
        <TabsPanel value="categories">
          {categories ? (
            <CategoryTree categories={categories} />
          ) : (
            <Skeleton className="h-96 rounded-2xl" />
          )}
        </TabsPanel>
        <TabsPanel value="brands">
          {brands && categories ? (
            <Brands brands={brands} categories={categories} />
          ) : (
            <Skeleton className="h-96 rounded-2xl" />
          )}
        </TabsPanel>
      </Tabs>
    </div>
  );
}

/** "Electronics › Phones": the category's place in the tree, in the page's language. */
function pathOf(c: AdminCategory, all: AdminCategory[], locale: Locale) {
  const names: string[] = [];
  for (let p = all.find((x) => x.id === c.parent); p; p = all.find((x) => x.id === p!.parent)) {
    names.unshift(p.name[locale]);
  }
  return names.join(" › ");
}

function CategoryTree({ categories }: { categories: AdminCategory[] }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const roots = categories.filter((c) => !c.parent);
  const [selected, setSelected] = useState<string | "new">(roots[0]?.id ?? "new");
  const [open, setOpen] = useState<Set<string>>(() => new Set(roots[0] ? [roots[0].id] : []));
  const current = selected === "new" ? undefined : categories.find((c) => c.id === selected);
  const children = (id: string) => categories.filter((c) => c.parent === id);
  // Products in a category and every category under it
  const total = (c: AdminCategory): number =>
    c.products + children(c.id).reduce((a, x) => a + total(x), 0);

  const rows = (list: AdminCategory[], depth: number): React.ReactNode =>
    list.map((c) => {
      const kids = children(c.id);
      const expanded = open.has(c.id);
      return (
        <li key={c.id}>
          <div
            className={cn(
              "flex min-h-11 items-center gap-1 rounded-md pe-2 text-[13.5px]",
              selected === c.id && "bg-soft font-bold",
            )}
            style={{ paddingInlineStart: depth * 18 }}
          >
            <button
              type="button"
              aria-label={t(expanded ? "categories.collapse" : "categories.expand", {
                name: c.name[locale],
              })}
              aria-expanded={expanded}
              disabled={!kids.length}
              onClick={() =>
                setOpen((o) => {
                  const next = new Set(o);
                  if (expanded) next.delete(c.id);
                  else next.add(c.id);
                  return next;
                })
              }
              className="flex size-8 cursor-pointer items-center justify-center disabled:invisible"
            >
              <ChevronRight
                className={cn(
                  "size-4 transition-transform duration-(--duration-fast) rtl:-scale-x-100",
                  expanded && "rotate-90 rtl:-rotate-90",
                )}
                strokeWidth={1.8}
                aria-hidden
              />
            </button>
            <button
              type="button"
              aria-current={selected === c.id}
              onClick={() => setSelected(c.id)}
              className="flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-2 text-start"
            >
              <span>{c.name[locale]}</span>
              <span className="text-xs font-medium text-text-label tabular-nums">
                <Count value={total(c)} />
              </span>
            </button>
          </div>
          {expanded && kids.length > 0 && <ul>{rows(kids, depth + 1)}</ul>}
        </li>
      );
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start gap-5 max-lg:grid-cols-1 max-md:gap-3">
      <section className={cn(panel, "flex flex-col gap-2 p-4 max-lg:order-2")}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold">{t("categories.tree")}</h2>
          <Button size="44" variant="white" onClick={() => setSelected("new")}>
            <Plus className="size-4" strokeWidth={2} aria-hidden />
            {t("categories.new")}
          </Button>
        </div>
        <ul>{rows(roots, 0)}</ul>
      </section>
      <CategoryEditor
        key={selected}
        category={current}
        categories={categories}
        path={current ? pathOf(current, categories, locale) : ""}
        onCreated={setSelected}
        onDeleted={() => setSelected(roots[0]?.id ?? "new")}
      />
    </div>
  );
}

/** A category's form; with `request`, it adds a seller's requested category through it. */
export function CategoryEditor({
  category: c,
  categories,
  path,
  request,
  onCreated,
  onDeleted,
}: {
  category?: AdminCategory;
  categories: AdminCategory[];
  path: string;
  request?: { id: string; name: string; locale: string; parent?: string };
  onCreated: (id: string) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const { data: types } = useAdminTypes();
  const empty: Names = { en: "", fa: "", ar: "", ckb: "" };
  const [names, setNames] = useState<Names>(
    c?.name ?? (request ? { ...empty, [request.locale]: request.name } : empty),
  );
  const [parent, setParent] = useState(c?.parent ?? request?.parent ?? "");
  const [type, setType] = useState(c?.productType.id ?? "");
  const [icon, setIcon] = useState(c?.icon ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const body = {
    name: names,
    parent: parent || null,
    productType: type,
    ...(icon && { icon }),
  };
  const save = useAdminMutation(() =>
    c
      ? api.PATCH("/api/admin/categories/{id}", { params: { path: { id: c.id } }, body })
      : request
        ? api.POST("/api/admin/requests/category/{id}/add", {
            params: { path: { id: request.id } },
            body,
          })
        : api.POST("/api/admin/categories", { body }),
  );
  const remove = useAdminMutation(() =>
    api.DELETE("/api/admin/categories/{id}", { params: { path: { id: c!.id } } }),
  );
  const errors = fieldsOf(save.error);
  const hasKids = !!c && categories.some((x) => x.parent === c.id);
  const locked = !!c && (c.products > 0 || hasKids);
  // A category can't go under itself or anything below it
  const below = new Set<string>();
  if (c) {
    const walk = (id: string) => {
      below.add(id);
      categories.filter((x) => x.parent === id).forEach((x) => walk(x.id));
    };
    walk(c.id);
  }

  const submit = () =>
    save.mutate(undefined, {
      onSuccess: (data) => {
        notify.success(t("categories.saved"));
        if (!c && data && typeof data === "object" && "id" in data) onCreated(String(data.id));
      },
      onError: (e) => !Object.keys(fieldsOf(e)).length && notify.error(t("saveFailed")),
    });

  return (
    <section className={cn(panel, "flex flex-col gap-4 p-5 max-md:p-4")}>
      <div>
        {path && <span className="text-xs text-text-label">{path}</span>}
        <h2 className="text-xl font-extrabold tracking-tight max-md:text-base">
          {c ? c.name[locale] : t("categories.new")}
        </h2>
        {c && (
          <StatusPill tone="grey" className="mt-1 md:hidden">
            {t("categories.products", { count: c.products, n: n(c.products) })}
          </StatusPill>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
        {LANGS.map((lang) => (
          <div key={lang} className="flex flex-col gap-1.5">
            <Label htmlFor={`name-${lang}`}>{t(`langs.${lang}`)}</Label>
            <Input
              id={`name-${lang}`}
              dir={lang === "en" ? "ltr" : "rtl"}
              lang={lang}
              value={names[lang]}
              aria-invalid={!!errors[`name.${lang}`]}
              onChange={(e) => setNames((x) => ({ ...x, [lang]: e.target.value }))}
            />
            {errors[`name.${lang}`] && (
              <span className="text-[13px] text-error-text">{errors[`name.${lang}`]}</span>
            )}
          </div>
        ))}
        <div className="flex flex-col gap-1.5">
          <Label>{t("categories.parent")}</Label>
          <Select
            aria-label={t("categories.parent")}
            value={parent}
            onValueChange={(v) => setParent(v ?? "")}
            items={[
              { value: "", label: t("categories.topLevel") },
              ...categories
                .filter((x) => !below.has(x.id))
                .map((x) => ({ value: x.id, label: x.name[locale] })),
            ]}
          />
          {errors.parent && <span className="text-[13px] text-error-text">{errors.parent}</span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("categories.type")}</Label>
          <Select
            aria-label={t("categories.type")}
            value={type}
            disabled={!!c && c.products > 0}
            placeholder={t("pick")}
            onValueChange={(v) => setType(v ?? "")}
            items={(types ?? []).map((x) => ({ value: x.id, label: x.name }))}
          />
          {errors.productType && (
            <span className="text-[13px] text-error-text">{errors.productType}</span>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-text-body">{t("categories.icon")}</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("categories.icon")}>
          {ICONS.map(([name, Icon]) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={icon === name}
              aria-label={t(`categories.icons.${name}`)}
              onClick={() => setIcon(name)}
              className={cn(
                "flex size-11 cursor-pointer items-center justify-center rounded-md border bg-surface",
                icon === name ? "border-2 border-ink" : "m-px border-line-control",
              )}
            >
              <Icon className="size-5" strokeWidth={1.8} aria-hidden />
            </button>
          ))}
        </div>
      </div>
      {locked && (
        <p className="flex items-start gap-2 rounded-xl bg-page px-4 py-3 text-[13px] text-text-support">
          <Info className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
          {c.products > 0
            ? t("categories.locked", { count: c.products, n: n(c.products) })
            : t("categories.lockedKids")}
        </p>
      )}
      <AnimatePresence initial={false}>
        {confirmDelete && c && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 rounded-md border border-error-border bg-error-confirm p-3.5">
              <p className="text-[13.5px]">
                <b>{t("categories.deleteTitle", { name: c.name[locale] })}</b>{" "}
                {t("categories.deleteText")}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
                <Button
                  size="44"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(undefined, {
                      onSuccess: () => {
                        notify.success(t("categories.deleted"));
                        onDeleted();
                      },
                      onError: () => notify.error(t("saveFailed")),
                    })
                  }
                >
                  {t("categories.delete")}
                </Button>
                <Button size="44" variant="white" onClick={() => setConfirmDelete(false)}>
                  {t("keep")}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:grid-cols-2">
        <Button size="44" disabled={save.isPending} onClick={submit} className="max-md:h-12">
          {t(c ? "categories.save" : "categories.add")}
        </Button>
        {c && (
          <Button
            size="44"
            variant="white"
            disabled={locked}
            onClick={() => setConfirmDelete(true)}
            className="max-md:h-12 max-md:bg-soft"
          >
            <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
            {t("categories.delete")}
          </Button>
        )}
      </div>
    </section>
  );
}

function Brands({ brands, categories }: { brands: AdminBrand[]; categories: AdminCategory[] }) {
  const t = useTranslations("Admin");
  const n = useN();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const toggle = useAdminMutation(({ id, hidden }: { id: string; hidden: boolean }) =>
    api.PATCH("/api/admin/brands/{id}", { params: { path: { id } }, body: { hidden } }),
  );
  const flip = (b: AdminBrand) =>
    toggle.mutate(
      { id: b.id, hidden: !b.hidden },
      { onError: () => notify.error(t("saveFailed")) },
    );

  return (
    <section className={cn(panel, "overflow-hidden")}>
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-[15px] font-bold">
          {t("categories.brandsCount", { count: brands.length, n: n(brands.length) })}
        </h2>
        <Button size="44" variant="white" onClick={() => setEditing("new")}>
          <Plus className="size-4" strokeWidth={2} aria-hidden />
          {t("categories.newBrand")}
        </Button>
      </div>
      <AnimatePresence initial={false}>
        {editing === "new" && (
          <BrandEditor key="new" categories={categories} onDone={() => setEditing(null)} />
        )}
      </AnimatePresence>
      <table className="w-full table-fixed text-[13.5px] max-md:hidden">
        <thead className="bg-page">
          <tr>
            <th scope="col" className={cn(th, "w-[30%] border-t")}>
              {t("cols.brand")}
            </th>
            <th scope="col" className={cn(th, "w-[34%] border-t")}>
              {t("cols.categories")}
            </th>
            <th scope="col" className={cn(th, "w-[13%] border-t")}>
              {t("cols.products")}
            </th>
            <th scope="col" className={cn(th, "w-[13%] border-t")}>
              {t("cols.status")}
            </th>
            <th scope="col" className={cn(th, "w-[10%] border-t")}>
              <span className="sr-only">{t("cols.actions")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {brands.map((b) => (
            <BrandRow
              key={b.id}
              brand={b}
              categories={categories}
              editing={editing === b.id}
              onEdit={() => setEditing(editing === b.id ? null : b.id)}
              onFlip={() => flip(b)}
            />
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col px-4 md:hidden">
        {brands.map((b) => (
          <li key={b.id} className="flex min-h-15 items-center gap-3 border-t border-line-divider">
            <BrandTile name={b.name} />
            <span className="min-w-0 flex-1">
              <b className="block text-[14.5px]">{b.name}</b>
              <span className="block truncate text-xs text-text-label">
                {b.categories.map((c) => c.name).join(t("comma"))} ·{" "}
                {t("categories.products", { count: b.products, n: n(b.products) })}
              </span>
            </span>
            <Switch
              aria-label={t("categories.visible", { name: b.name })}
              checked={!b.hidden}
              onCheckedChange={() => flip(b)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BrandTile({ name }: { name: string }) {
  return (
    <span className="flex size-9 flex-none items-center justify-center rounded-md bg-page text-xs font-extrabold">
      {initials(name)}
    </span>
  );
}

function BrandRow({
  brand: b,
  categories,
  editing,
  onEdit,
  onFlip,
}: {
  brand: AdminBrand;
  categories: AdminCategory[];
  editing: boolean;
  onEdit: () => void;
  onFlip: () => void;
}) {
  const t = useTranslations("Admin");
  return (
    <>
      <tr className="border-t border-line-divider">
        <th scope="row" className="px-4 py-3 text-start">
          <span className="flex items-center gap-3">
            <BrandTile name={b.name} />
            <b>{b.name}</b>
          </span>
        </th>
        <td className="px-4 py-3 text-text-support">
          {b.categories.map((c) => c.name).join(t("comma"))}
        </td>
        <td className="px-4 py-3 tabular-nums">
          <Count value={b.products} />
        </td>
        <td className="px-4 py-3">
          <span className="flex items-center gap-2">
            <Switch
              aria-label={t("categories.visible", { name: b.name })}
              checked={!b.hidden}
              onCheckedChange={onFlip}
            />
            <span className="text-xs text-text-label">
              {t(b.hidden ? "categories.off" : "categories.on")}
            </span>
          </span>
        </td>
        <td className="px-4 py-3">
          <button
            type="button"
            aria-label={t("categories.editBrand", { name: b.name })}
            aria-expanded={editing}
            onClick={onEdit}
            className="ms-auto flex size-9 cursor-pointer items-center justify-center rounded-md border border-line-control hover:border-text-label"
          >
            <Pencil className="size-4" strokeWidth={1.8} aria-hidden />
          </button>
        </td>
      </tr>
      <AnimatePresence initial={false}>
        {editing && (
          <tr>
            <td colSpan={5}>
              <BrandEditor brand={b} categories={categories} onDone={onEdit} />
            </td>
          </tr>
        )}
      </AnimatePresence>
    </>
  );
}

function BrandEditor({
  brand: b,
  categories,
  onDone,
}: {
  brand?: AdminBrand;
  categories: AdminCategory[];
  onDone: () => void;
}) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const [name, setName] = useState(b?.name ?? "");
  const [picked, setPicked] = useState<string[]>(b?.categories.map((c) => c.id) ?? []);
  const body = { name: name.trim(), categories: picked };
  const save = useAdminMutation(() =>
    b
      ? api.PATCH("/api/admin/brands/{id}", { params: { path: { id: b.id } }, body })
      : api.POST("/api/admin/brands", { body }),
  );
  const errors = fieldsOf(save.error);
  // Top-level categories, and any deeper one the brand already has
  const roots = categories.filter((c) => !c.parent || picked.includes(c.id));
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div className="m-4 mt-0 flex flex-col gap-3 rounded-xl border border-line-card p-4 max-md:border-0 max-md:bg-page">
        <div className="flex max-w-80 flex-col gap-1.5">
          <Label htmlFor={`brand-${b?.id ?? "new"}`}>{t("categories.brandName")}</Label>
          <Input
            id={`brand-${b?.id ?? "new"}`}
            value={name}
            aria-invalid={!!errors.name}
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && <span className="text-[13px] text-error-text">{errors.name}</span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-text-body">{t("cols.categories")}</span>
          <div className="flex flex-wrap gap-2">
            {roots.map((c) => (
              <Chip
                key={c.id}
                pressed={picked.includes(c.id)}
                onClick={() =>
                  setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))
                }
              >
                {c.name[locale]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            size="44"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(undefined, {
                onSuccess: () => {
                  notify.success(t("saved"));
                  onDone();
                },
                onError: (e) => !Object.keys(fieldsOf(e)).length && notify.error(t("saveFailed")),
              })
            }
          >
            {t(b ? "categories.saveBrand" : "categories.addBrand")}
          </Button>
          <Button size="44" variant="white" onClick={onDone}>
            {t("cancel")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
