"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminType,
  fieldsOf,
  useAdminMutation,
  useAdminTypes,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Switch } from "@/ui/switch";
import { notify } from "@/ui/toaster";
import { CatalogSections, PageHead, panel, th, useN } from "./admin-parts";

type Field = AdminType["fields"][number];
type Kind = Field["kind"];
// What the editor holds: existing fields keep their key; new ones have none until saved
type Draft = Omit<Field, "key" | "removed"> & { key?: string; id: string };
const KINDS: Kind[] = ["text", "number", "choice"];
const SWITCHES = ["required", "filter", "translated"] as const;

let next = 0;
const toDraft = (f: Field): Draft => ({ ...f, id: f.key });

/** Product types and their fields: the seller form, spec table and filters (A2/M-Admin-Types). */
export function TypesView() {
  const t = useTranslations("Admin");
  const n = useN();
  const { data: types } = useAdminTypes();
  const [picked, setPicked] = useState<string | "new" | null>(null);
  const current =
    picked === "new" ? undefined : (types?.find((x) => x.id === picked) ?? types?.[0]);
  const newType = (
    <Button size="46" onClick={() => setPicked("new")} className="max-md:hidden">
      <Plus className="size-4.5" strokeWidth={2} aria-hidden />
      {t("types.new")}
    </Button>
  );
  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("catalog.types")}
        sub={t("types.sub")}
        note={types && t("types.count", { count: types.length, n: n(types.length) })}
        action={newType}
      />
      <CatalogSections />
      {!types ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : (
        <>
          <div
            role="tablist"
            aria-label={t("types.list")}
            className="flex gap-2.5 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-5 md:flex-wrap"
          >
            {types.map((x) => {
              const on = picked !== "new" && x.id === current?.id;
              return (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setPicked(x.id)}
                  className={cn(
                    "flex flex-none cursor-pointer flex-col items-start rounded-xl bg-surface px-4 py-2.5 text-start",
                    on
                      ? "border-2 border-ink"
                      : "m-px border border-line-card hover:border-line-strong",
                    "max-md:rounded-full max-md:py-2",
                  )}
                >
                  <b className="text-[14px]">{x.name}</b>
                  <span className="text-xs text-text-label tabular-nums max-md:hidden">
                    {t("types.meta", {
                      fields: n(x.fields.filter((f) => !f.removed).length),
                      products: n(x.products),
                    })}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPicked("new")}
              aria-selected={picked === "new"}
              role="tab"
              className={cn(
                "flex flex-none cursor-pointer items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-[14px] font-bold md:hidden",
                picked === "new" && "border-2 border-ink",
              )}
            >
              <Plus className="size-4" strokeWidth={2} aria-hidden />
              {t("types.new")}
            </button>
          </div>
          <Editor key={current?.id ?? "new"} type={current} />
        </>
      )}
    </div>
  );
}

function Editor({ type }: { type?: AdminType }) {
  const t = useTranslations("Admin");
  const n = useN();
  const [name, setName] = useState(type?.name ?? "");
  const [fields, setFields] = useState<Draft[]>(() =>
    (type?.fields ?? []).filter((f) => !f.removed).map(toDraft),
  );
  const [saved, setSaved] = useState(false);
  const save = useAdminMutation(() => {
    const body = {
      name: name.trim(),
      fields: fields.map((f) => ({
        key: f.key,
        label: f.label,
        kind: f.kind,
        required: f.required,
        filter: f.filter,
        axis: f.axis,
        unit: f.kind === "number" ? f.unit : undefined,
        choices: f.kind === "choice" ? f.choices : undefined,
        translated: f.kind === "text" && f.translated,
      })),
    };
    return type
      ? api.PATCH("/api/admin/types/{id}", { params: { path: { id: type.id } }, body })
      : api.POST("/api/admin/types", { body });
  });
  const errors = fieldsOf(save.error);
  const change = (id: string, patch: Partial<Draft>) => {
    setFields((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    setSaved(false);
  };
  const extra = (f: Draft) =>
    f.kind === "number"
      ? f.unit || t("types.noUnit")
      : f.kind === "choice"
        ? (f.choices ?? []).map((c) => c.label).join(t("comma"))
        : "";

  const submit = () =>
    save.mutate(undefined, {
      onSuccess: () => {
        setSaved(true);
        notify.success(t("types.saved"));
      },
      onError: (e) => !Object.keys(fieldsOf(e)).length && notify.error(t("saveFailed")),
    });

  const problems = Object.values(errors);
  return (
    <div className="flex flex-col gap-4 max-md:gap-3">
      <section className={cn(panel, "flex flex-col gap-4 p-5 max-md:p-4")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {type ? (
              <h2 className="text-xl font-extrabold tracking-tight max-md:text-base">
                {type.name}
              </h2>
            ) : (
              <div className="flex max-w-80 flex-col gap-1.5">
                <Label htmlFor="type-name">{t("types.name")}</Label>
                <Input
                  id="type-name"
                  value={name}
                  aria-invalid={!!errors.name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            {type && (
              <p className="text-[13px] text-text-label">
                {t("types.usedBy", {
                  categories: type.categories.join(t("comma")) || t("types.noCategories"),
                  n: n(type.products),
                })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 max-md:hidden">
            {saved && (
              <span className="text-[13px] font-semibold text-success-text">
                {t("types.savedShort")}
              </span>
            )}
            <Button size="46" disabled={save.isPending} onClick={submit}>
              {t("types.save")}
            </Button>
          </div>
        </div>
        {type && type.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {type.categories.map((c) => (
              <StatusPill key={c} tone="grey">
                {c}
              </StatusPill>
            ))}
          </div>
        )}
        {problems.length > 0 && (
          <ul
            role="alert"
            className="rounded-md border border-error-border bg-error-tint px-4 py-3 text-[13px] text-error-text"
          >
            {[...new Set(problems)].map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        {fields.length === 0 ? (
          <p className="rounded-xl bg-page px-4 py-6 text-center text-[13.5px] text-text-label">
            {t("types.noFields")}
          </p>
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border border-line-card max-xl:hidden">
              <table className="w-full table-fixed text-[13.5px]">
                <thead className="bg-page">
                  <tr>
                    <th scope="col" className={cn(th, "w-[20%]")}>
                      {t("types.field")}
                    </th>
                    <th scope="col" className={cn(th, "w-[11%]")}>
                      {t("types.kind")}
                    </th>
                    <th scope="col" className={cn(th, "w-[28%]")}>
                      {t("types.unitOrChoices")}
                    </th>
                    {SWITCHES.map((s) => (
                      <th key={s} scope="col" className={cn(th, "w-[11%]")}>
                        {t(`types.${s}`)}
                      </th>
                    ))}
                    <th scope="col" className={cn(th, "w-[8%]")}>
                      <span className="sr-only">{t("types.remove")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((f) => (
                    <tr key={f.id} className="border-b border-line-divider last:border-0">
                      <th scope="row" className="px-4 py-2.5 text-start font-semibold">
                        {f.label}
                      </th>
                      <td className="px-4 py-2.5">{t(`types.kinds.${f.kind}`)}</td>
                      <td className="px-4 py-2.5 text-text-support">
                        <span className="block truncate">{extra(f)}</span>
                      </td>
                      {SWITCHES.map((s) => (
                        <td key={s} className="px-4 py-2.5">
                          {(s !== "translated" || f.kind === "text") && (
                            <Switch
                              aria-label={t(`types.${s}Name`, { name: f.label })}
                              checked={f[s]}
                              onCheckedChange={(v) => change(f.id, { [s]: v })}
                            />
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-2.5">
                        <RemoveButton
                          field={f}
                          onRemove={() => setFields((l) => l.filter((x) => x.id !== f.id))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col xl:hidden">
              {fields.map((f, i) => (
                <li
                  key={f.id}
                  className={cn(
                    "flex flex-col gap-2 py-3",
                    i > 0 && "border-t border-line-divider",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <b className="block text-[14.5px]">{f.label}</b>
                      <span className="block truncate text-xs text-text-label">
                        {[t(`types.kinds.${f.kind}`), extra(f)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <RemoveButton
                      field={f}
                      onRemove={() => setFields((l) => l.filter((x) => x.id !== f.id))}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SWITCHES.filter((s) => s !== "translated" || f.kind === "text").map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={f[s]}
                        onClick={() => change(f.id, { [s]: !f[s] })}
                        className={cn(
                          "h-8 cursor-pointer rounded-full px-3 text-[12.5px] font-semibold",
                          f[s] ? "bg-ink text-surface" : "bg-page text-text-support",
                        )}
                      >
                        {t(`types.${s}`)}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <AddField
          taken={fields.map((f) => f.label.trim().toLowerCase())}
          onAdd={(f) => {
            setFields((l) => [...l, f]);
            setSaved(false);
          }}
        />
        <p className="text-[12.5px] leading-normal text-text-label max-md:hidden">
          {t("types.note")}
        </p>
      </section>
      <Button size="52" disabled={save.isPending} onClick={submit} className="md:hidden">
        {saved ? t("types.savedShort") : t("types.save")}
      </Button>
    </div>
  );
}

function RemoveButton({ field, onRemove }: { field: Draft; onRemove: () => void }) {
  const t = useTranslations("Admin");
  return (
    <button
      type="button"
      aria-label={t("types.removeName", { name: field.label })}
      onClick={onRemove}
      className="ms-auto flex size-9 flex-none cursor-pointer items-center justify-center rounded-md border border-line-control hover:border-text-label max-md:border-0 max-md:bg-page"
    >
      <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
    </button>
  );
}

function AddField({ taken, onAdd }: { taken: string[]; onAdd: (f: Draft) => void }) {
  const t = useTranslations("Admin");
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<Kind>("text");
  const [extra, setExtra] = useState("");
  const [error, setError] = useState("");
  const choices = extra
    .split(/[,،]/)
    .map((c) => c.trim())
    .filter(Boolean);

  const add = () => {
    const name = label.trim();
    if (!name) return setError(t("types.errName"));
    if (taken.includes(name.toLowerCase())) return setError(t("types.errDuplicate", { name }));
    if (kind === "choice" && choices.length < 2) return setError(t("types.errChoices"));
    onAdd({
      id: `new-${++next}`,
      label: name,
      kind,
      unit: kind === "number" ? extra.trim() || undefined : undefined,
      choices: kind === "choice" ? choices.map((c) => ({ label: c })) : undefined,
      required: false,
      filter: false,
      translated: false,
      axis: false,
    });
    setLabel("");
    setExtra("");
    setError("");
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-page p-4 max-md:rounded-[16px]">
      <b className="text-[14px]">{t("types.addField")}</b>
      <div className="grid grid-cols-[minmax(0,1fr)_16rem_minmax(0,1fr)_auto] items-end gap-3 max-md:grid-cols-1">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="field-name">{t("types.name")}</Label>
          <Input
            id="field-name"
            placeholder={t("types.namePh")}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setError("");
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-text-body">{t("types.kind")}</span>
          <Segmented
            aria-label={t("types.kind")}
            value={kind}
            onValueChange={(v) => setKind(v as Kind)}
            className="h-11.5 max-md:h-12"
            options={KINDS.map((k) => ({ value: k, label: t(`types.kinds.${k}`) }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="field-extra">
            {t(kind === "choice" ? "types.choices" : "types.unit")}
          </Label>
          <Input
            id="field-extra"
            disabled={kind === "text"}
            placeholder={t(
              kind === "choice"
                ? "types.choicesPh"
                : kind === "number"
                  ? "types.unitPh"
                  : "types.noExtra",
            )}
            value={kind === "text" ? "" : extra}
            onChange={(e) => {
              setExtra(e.target.value);
              setError("");
            }}
          />
        </div>
        <Button size="46" variant="white" onClick={add} className="max-md:h-12">
          <Plus className="size-4" strokeWidth={2} aria-hidden />
          {t("types.add")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-error-text">
          {error}
        </p>
      )}
    </div>
  );
}
