"use client";

import { ChevronDown, KeyRound, Lock, LockOpen, Search, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useDeferredValue, useState } from "react";
import { formatDate, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminUser,
  type UserType,
  useAdminMutation,
  useAdminUsers,
} from "@/modules/admin/use-admin";
import { useMe } from "@/modules/auth/use-me";
import { Avatar } from "@/components/avatar";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";
import { card, mcard, PageHead, Pager, range, th, useN } from "./admin-parts";

const TYPES = ["all", "buyers", "sellers", "admins", "blocked"] as const satisfies UserType[];
const REASONS = ["fake", "fraud", "abuse", "other"] as const;
const ROLE_TONE = { user: "grey", seller: "navy", superadmin: "ink" } as const;

function RolePill({ role }: { role: AdminUser["roles"][number] }) {
  const t = useTranslations("Admin");
  if (ROLE_TONE[role] === "ink")
    return (
      <span className="inline-flex h-6 items-center rounded-full bg-ink px-2.5 text-xs font-bold text-surface max-md:text-[11.5px]">
        {t("users.roles.superadmin")}
      </span>
    );
  return (
    <StatusPill tone={ROLE_TONE[role] as "grey" | "navy"}>{t(`users.roles.${role}`)}</StatusPill>
  );
}

function StatePill({ blocked }: { blocked: boolean }) {
  const t = useTranslations("Admin");
  return (
    <StatusPill tone={blocked ? "red" : "green"} className="gap-1.5">
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", blocked ? "bg-error-text" : "bg-live")}
      />
      {t(blocked ? "users.blocked" : "users.active")}
    </StatusPill>
  );
}

/** Every account with search and type filters, opening into Account, Access and Actions. */
export function UsersView() {
  const t = useTranslations("Admin");
  const n = useN();
  const [typed, setTyped] = useState("");
  const q = useDeferredValue(typed.trim());
  const [type, setType] = useState<UserType>("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string>();
  const { data } = useAdminUsers({ q: q || undefined, type, page });
  const search = (value: string) => {
    setTyped(value);
    setPage(1);
  };
  const clear = () => {
    search("");
    setType("all");
  };
  const totals = data && { accounts: n(data.counts.all ?? 0), stores: n(data.counts.sellers ?? 0) };
  const shown = !data
    ? ""
    : data.total === 0
      ? t("users.none")
      : t("users.shown", {
          ...Object.fromEntries(
            Object.entries(range(page, data.pageSize, data.total)).map(([k, v]) => [k, n(v)]),
          ),
          total: n(data.total),
        });
  const toggle = (id: string) => setOpen((o) => (o === id ? undefined : id));
  const searchIcon = (
    <Search
      className="absolute inset-y-0 start-3.5 my-auto size-4.5 text-text-label"
      strokeWidth={1.8}
      aria-hidden
    />
  );

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("pages.users")}
        sub={totals && t("users.sub", totals)}
        note={totals && t("users.note", totals)}
        action={
          <label className="relative w-75 max-md:hidden">
            {searchIcon}
            <Input
              aria-label={t("users.search")}
              placeholder={t("users.search")}
              value={typed}
              onChange={(e) => search(e.target.value)}
              className="ps-10"
            />
          </label>
        }
      />
      <label className="relative md:hidden">
        {searchIcon}
        <Input
          aria-label={t("users.search")}
          placeholder={t("users.search")}
          value={typed}
          onChange={(e) => search(e.target.value)}
          className="border-transparent ps-10"
        />
      </label>
      <div className="flex flex-wrap gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5">
        {TYPES.map((k) => (
          <Chip
            key={k}
            pressed={type === k}
            count={data ? n(data.counts[k] ?? 0) : undefined}
            onClick={() => {
              setType(k);
              setPage(1);
            }}
          >
            {t(`users.types.${k}`)}
          </Chip>
        ))}
      </div>

      {!data ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : data.users.length === 0 ? (
        <EmptyState
          icon={<Users strokeWidth={1.6} />}
          title={t("users.noMatch")}
          text={t("users.noMatchText")}
          action={
            <Button variant="white" size="44" onClick={clear}>
              {t("clearFilters")}
            </Button>
          }
        />
      ) : (
        <>
          <section className={cn(card, "overflow-hidden max-md:hidden")}>
            <table className="w-full table-fixed text-[13.5px]">
              <thead className="bg-page">
                <tr>
                  <th scope="col" className={cn(th, "w-[30%]")}>
                    {t("users.cols.account")}
                  </th>
                  <th scope="col" className={cn(th, "w-[17%]")}>
                    {t("users.cols.roles")}
                  </th>
                  <th scope="col" className={cn(th, "w-[13%]")}>
                    {t("users.cols.joined")}
                  </th>
                  <th scope="col" className={cn(th, "w-[22%]")}>
                    {t("users.cols.activity")}
                  </th>
                  <th scope="col" className={cn(th, "w-[11%]")}>
                    {t("cols.status")}
                  </th>
                  <th scope="col" className={cn(th, "w-[7%]")}>
                    <span className="sr-only">{t("open")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <UserRow key={u.id} user={u} open={open === u.id} onToggle={() => toggle(u.id)} />
                ))}
              </tbody>
            </table>
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </section>

          <div className="flex flex-col gap-3 md:hidden">
            {data.users.map((u) => (
              <UserCard key={u.id} user={u} open={open === u.id} onToggle={() => toggle(u.id)} />
            ))}
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
}

/** "12 orders · $3,412.40 spent", and the store or block reason under it. */
function useActivity(u: AdminUser) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  return [
    t("users.spent", {
      count: u.orders,
      n: n(u.orders),
      amount: formatPrice(u.spentCents, locale),
    }),
    u.blocked && u.blockReason
      ? t("users.blockedFor", { reason: u.blockReason })
      : (u.store?.name ?? ""),
  ] as const;
}

function useDates() {
  const locale = useLocale() as Locale;
  return {
    day: (iso: string) =>
      formatDate(iso, locale, { day: "numeric", month: "short", year: "numeric" }),
    time: (iso: string) =>
      formatDate(iso, locale, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
  };
}

function UserRow({
  user: u,
  open,
  onToggle,
}: {
  user: AdminUser;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("Admin");
  const [act, act2] = useActivity(u);
  const { day } = useDates();
  return (
    <Fragment>
      <tr className={cn("border-line-divider", !open && "border-b last:border-0")}>
        <th scope="row" className="px-4 py-3 text-start font-normal">
          <span className="flex items-center gap-3">
            <Avatar name={u.name} url={u.avatarUrl ?? null} className="size-9 text-xs" />
            <span className="min-w-0">
              <b className="block truncate text-[13.5px]">{u.name}</b>
              <span className="block truncate text-[12.5px] text-text-label" dir="ltr">
                {u.email}
              </span>
            </span>
          </span>
        </th>
        <td className="px-4 py-3">
          <span className="flex flex-wrap gap-1.5">
            {u.roles.map((r) => (
              <RolePill key={r} role={r} />
            ))}
          </span>
        </td>
        <td className="px-4 py-3 text-text-support tabular-nums">{day(u.joinedAt)}</td>
        <td className="px-4 py-3 leading-snug">
          {act}
          <span className="block truncate text-[12.5px] text-text-label">{act2}</span>
        </td>
        <td className="px-4 py-3">
          <StatePill blocked={u.blocked} />
        </td>
        <td className="px-4 py-3 text-end">
          <button
            type="button"
            aria-expanded={open}
            aria-label={t(open ? "users.close" : "users.openName", { name: u.name })}
            onClick={onToggle}
            className="ms-auto flex size-9 cursor-pointer items-center justify-center rounded-md border border-line-control hover:border-text-label"
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform duration-(--duration-fast)",
                open && "rotate-180",
              )}
              strokeWidth={1.8}
              aria-hidden
            />
          </button>
        </td>
      </tr>
      {open && (
        <tr className="border-b border-line-divider last:border-0">
          <td colSpan={6} className="px-4 pt-1 pb-4">
            <UserDetail user={u} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

const sectionHead = "text-[11.5px] font-bold tracking-[0.06em] text-text-label uppercase";

/** The open row: one white card with Account, Access and Actions side by side. */
function UserDetail({ user: u }: { user: AdminUser }) {
  const t = useTranslations("Admin");
  const { day, time } = useDates();
  return (
    <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.9fr)] rounded-[14px] border border-line-card bg-surface text-start">
      <section className="flex min-w-0 flex-col gap-3 px-5 py-4.5">
        <h3 className={sectionHead}>{t("users.account")}</h3>
        <dl className="grid grid-cols-2 gap-4 text-[13px]">
          <Fact
            label={t("users.via")}
            value={u.signedInWith.map((v) => t(`users.vias.${v}`)).join(", ")}
          />
          <Fact
            label={t("users.email")}
            value={t(u.emailVerified ? "users.verified" : "users.notVerified")}
          />
          <Fact label={t("users.phone")} value={u.phone ?? t("users.notAdded")} ltr={!!u.phone} />
          <Fact
            label={t("users.lastActive")}
            value={u.lastActiveAt ? time(u.lastActiveAt) : t("users.never")}
          />
        </dl>
      </section>
      <section className="flex min-w-0 flex-col gap-3 border-s border-line-divider px-5 py-4.5">
        <h3 className={sectionHead}>{t("users.access")}</h3>
        <AccessRow
          title={t("users.roles.seller")}
          note={
            u.store
              ? t("users.storeSince", { store: u.store.name, since: day(u.store.since) })
              : t("users.noStore")
          }
          on={!!u.store}
          onLabel={t("users.active")}
          offLabel={t("users.noneLabel")}
        />
        <AdminAccess user={u} />
        <p className="border-t border-line-divider pt-3 text-xs leading-normal text-text-label">
          {t("users.accessNote")}
        </p>
      </section>
      <section className="flex min-w-0 flex-col gap-3 border-s border-line-divider px-5 py-4.5">
        <h3 className={sectionHead}>{t("users.actions")}</h3>
        <UserActions user={u} />
      </section>
    </div>
  );
}

function Fact({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-label">{label}</dt>
      <dd className="mt-0.5 font-semibold break-words" dir={ltr ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}

function AccessRow({
  title,
  note,
  on,
  onLabel,
  offLabel,
  dark,
}: {
  title: string;
  note: string;
  on: boolean;
  onLabel: string;
  offLabel: string;
  dark?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="min-w-0">
        <b className="block">{title}</b>
        <span className="text-xs text-text-label">{note}</span>
      </span>
      {on && dark ? (
        <span className="inline-flex h-6 items-center rounded-full bg-ink px-2.5 text-xs font-bold text-surface">
          {onLabel}
        </span>
      ) : (
        <StatusPill tone={on ? "navy" : "grey"}>{on ? onLabel : offLabel}</StatusPill>
      )}
    </div>
  );
}

/** Super-admin: Yes or No, and Remove for another admin who is not protected. */
function AdminAccess({ user: u, mobile }: { user: AdminUser; mobile?: boolean }) {
  const t = useTranslations("Admin");
  const { data: me } = useMe();
  const isAdmin = u.roles.includes("superadmin");
  const demote = useAdminMutation(() =>
    api.POST("/api/admin/users/{id}/demote", { params: { path: { id: u.id } } }),
  );
  const canDemote = isAdmin && !u.protected && me?.id !== u.id;
  return (
    <div className={cn("flex flex-col gap-2", mobile && "rounded-xl bg-page px-3 py-2.5")}>
      <AccessRow
        title={t("users.roles.superadmin")}
        note={t(mobile ? "users.adminNoteShort" : "users.adminNote")}
        on={isAdmin}
        dark
        onLabel={t("users.yes")}
        offLabel={t("users.no")}
      />
      {canDemote && (
        <button
          type="button"
          disabled={demote.isPending}
          className="cursor-pointer self-start text-[13px] font-bold text-error-text"
          onClick={() =>
            demote.mutate(undefined, {
              onSuccess: () => notify.success(t("users.demoted", { name: u.name })),
              onError: () => notify.error(t("saveFailed")),
            })
          }
        >
          {t("users.demote")}
        </button>
      )}
    </div>
  );
}

/** Password reset link, Block with a reason, Unblock; protected and own accounts say why not. */
function UserActions({ user: u, mobile }: { user: AdminUser; mobile?: boolean }) {
  const t = useTranslations("Admin");
  const { data: me } = useMe();
  const [blocking, setBlocking] = useState(false);
  const [sent, setSent] = useState(false);
  const mine = me?.id === u.id;
  const reset = useAdminMutation(() =>
    api.POST("/api/admin/users/{id}/password-reset", { params: { path: { id: u.id } } }),
  );
  const unblock = useAdminMutation(() =>
    api.POST("/api/admin/users/{id}/unblock", { params: { path: { id: u.id } } }),
  );
  const failed = () => notify.error(t("saveFailed"));
  const btn = mobile
    ? "h-12 w-full border-0 bg-soft text-[14.5px]"
    : "h-10.5 w-full justify-start px-4 text-[13.5px]";

  if (u.protected && !mine) {
    return <p className="text-[13px] leading-normal text-text-label">{t("users.protected")}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {!mobile && u.email && (
        <Button
          variant="white"
          className={btn}
          disabled={reset.isPending || sent}
          onClick={() =>
            reset.mutate(undefined, {
              onSuccess: () => {
                setSent(true);
                notify.success(t("users.resetSent", { email: u.email ?? "" }));
              },
              onError: failed,
            })
          }
        >
          <KeyRound className="size-4" strokeWidth={1.8} aria-hidden />
          {t(sent ? "users.resetDone" : "users.reset")}
        </Button>
      )}
      {!mine && !u.blocked && !blocking && (
        <Button
          variant="white"
          className={cn(btn, "text-error-text")}
          aria-expanded={false}
          onClick={() => setBlocking(true)}
        >
          {!mobile && <Lock className="size-4" strokeWidth={1.8} aria-hidden />}
          {t("users.block")}
        </Button>
      )}
      <AnimatePresence initial={false}>
        {blocking && !u.blocked && (
          <BlockBox user={u} mobile={mobile} onClose={() => setBlocking(false)} />
        )}
      </AnimatePresence>
      {u.blocked && (
        <Button
          variant="white"
          className={btn}
          disabled={unblock.isPending}
          onClick={() =>
            unblock.mutate(undefined, {
              onSuccess: () => notify.success(t("users.unblocked", { name: u.name })),
              onError: failed,
            })
          }
        >
          {!mobile && <LockOpen className="size-4" strokeWidth={1.8} aria-hidden />}
          {t("users.unblock")}
        </Button>
      )}
    </div>
  );
}

function BlockBox({
  user: u,
  mobile,
  onClose,
}: {
  user: AdminUser;
  mobile?: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Admin");
  const [reason, setReason] = useState<(typeof REASONS)[number]>("fake");
  const [other, setOther] = useState("");
  const block = useAdminMutation((text: string) =>
    api.POST("/api/admin/users/{id}/block", {
      params: { path: { id: u.id } },
      body: { reason: text },
    }),
  );
  const error = (block.error as { error?: { fields?: { reason?: string } } } | null)?.error?.fields
    ?.reason;
  const items = REASONS.map((r) => ({ value: r, label: t(`users.reasons.${r}`) }));
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        role="group"
        aria-label={t("users.blockTitle", { name: u.name })}
        className="flex flex-col gap-2.5 rounded-xl border border-line-card p-3 max-md:rounded-[14px] max-md:border-0 max-md:bg-page"
      >
        {mobile ? (
          <>
            <b className="text-[13.5px]">{t("users.reasonLabel")}</b>
            <div className="flex flex-wrap gap-1.5">
              {items.map((r) => (
                <Chip key={r.value} pressed={reason === r.value} onClick={() => setReason(r.value)}>
                  {r.label}
                </Chip>
              ))}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label>{t("users.reasonLabel")}</Label>
            <Select
              aria-label={t("users.reasonLabel")}
              value={reason}
              onValueChange={(v) => v && setReason(v as (typeof REASONS)[number])}
              items={items}
              className="h-10"
            />
          </div>
        )}
        {reason === "other" && (
          <Input
            aria-label={t("users.otherReason")}
            placeholder={t("users.otherReason")}
            value={other}
            maxLength={200}
            aria-invalid={!!error}
            onChange={(e) => setOther(e.target.value)}
          />
        )}
        {error && <span className="text-[13px] text-error-text">{error}</span>}
        <div className="grid grid-cols-2 gap-2">
          <Button
            size={mobile ? "48" : "44"}
            className={mobile ? "" : "bg-error-text hover:bg-error-text/90"}
            disabled={block.isPending}
            onClick={() =>
              block.mutate(reason === "other" ? other.trim() : t(`users.reasons.${reason}`), {
                onSuccess: () => {
                  notify.success(t("users.blockedDone", { name: u.name }));
                  onClose();
                },
                onError: (e) =>
                  !(e as { error?: { fields?: object } })?.error?.fields &&
                  notify.error(t("saveFailed")),
              })
            }
          >
            {t("users.blockConfirm")}
          </Button>
          <Button size={mobile ? "48" : "44"} variant={mobile ? "soft" : "white"} onClick={onClose}>
            {t("cancel")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

function UserCard({
  user: u,
  open,
  onToggle,
}: {
  user: AdminUser;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("Admin");
  const [act] = useActivity(u);
  const { day, time } = useDates();
  return (
    <article className={cn(mcard, "flex flex-col gap-2.5 p-4")}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-3 text-start"
      >
        <Avatar name={u.name} url={u.avatarUrl ?? null} className="size-11 text-[13px]" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14.5px]">{u.name}</b>
          <span className="block truncate text-[12.5px] text-text-label" dir="ltr">
            {u.email}
          </span>
        </span>
        <StatePill blocked={u.blocked} />
      </button>
      <div className="flex flex-wrap items-center gap-1.5">
        {u.roles.map((r) => (
          <RolePill key={r} role={r} />
        ))}
        <span className="text-[12.5px] text-text-label">{act}</span>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2.5 border-t border-line-divider pt-2.5">
              <dl className="grid grid-cols-2 gap-2 text-[12.5px]">
                <Fact
                  label={t("users.via")}
                  value={u.signedInWith.map((v) => t(`users.vias.${v}`)).join(", ")}
                />
                <Fact
                  label={t("users.lastActive")}
                  value={u.lastActiveAt ? time(u.lastActiveAt) : t("users.never")}
                />
                <Fact
                  label={t("users.phone")}
                  value={u.phone ?? t("users.notAdded")}
                  ltr={!!u.phone}
                />
                <Fact label={t("users.cols.joined")} value={day(u.joinedAt)} />
              </dl>
              <AdminAccess user={u} mobile />
              <UserActions user={u} mobile />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}
