"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Smartphone } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useAuthForm } from "@/modules/auth/use-auth-form";
import { Button } from "@/ui/button";
import { ProblemsBox } from "@/ui/field";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Card } from "./card";
import { parseDevice } from "./device";

const cell = "border-t border-line-divider px-5 py-3.5 max-md:px-0 max-md:py-2.5";
const head =
  "border-y border-line-card bg-page px-5 py-3 text-start text-xs font-semibold text-text-label";

export function SessionsCard({ userId }: { userId: string }) {
  const t = useTranslations("Profile");
  const ts = useTranslations("SignIn");
  const account = useTranslations("Account");
  const locale = useLocale() as Locale;
  const queryClient = useQueryClient();
  const { busy, problems, setProblems, run } = useAuthForm();
  const { data, dataUpdatedAt, isError } = useQuery({
    queryKey: ["sessions", userId],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/me/sessions");
      if (!data) throw new Error(`GET /api/me/sessions answered ${response.status}`);
      return data.sessions;
    },
  });
  const others = data?.filter((s) => !s.current) ?? [];

  function signOut(ids: string[]) {
    run(async () => {
      const answers = await Promise.all(
        ids.map((id) => api.DELETE("/api/me/sessions/{id}", { params: { path: { id } } })),
      );
      // 404: that device signed out by itself meanwhile
      const failed = answers.some(({ response }) => !response.ok && response.status !== 404);
      if (failed) setProblems([ts("errors.generic")]);
      await queryClient.invalidateQueries({ queryKey: ["sessions", userId] });
    });
  }

  function lastActive(iso: string) {
    const minutes = Math.floor((dataUpdatedAt - Date.parse(iso)) / 60_000);
    if (minutes < 1) return t("justNow");
    if (minutes < 60) return t("minutesAgo", { n: formatNumber(minutes, locale) });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("hoursAgo", { n: formatNumber(hours, locale) });
    const days = Math.floor(hours / 24);
    return days < 7 ? t("daysAgo", { n: formatNumber(days, locale) }) : formatDate(iso, locale);
  }

  function deviceName({ browser, system }: ReturnType<typeof parseDevice>) {
    if (browser && system) return t("browserOn", { browser, system });
    return browser ?? system ?? t("unknownDevice");
  }

  return (
    <Card
      title={t("sessions")}
      text={t("sessionsText")}
      action={
        others.length > 0 && (
          <Button
            variant="white"
            size="44"
            aria-busy={busy}
            className="px-4 text-[13.5px] max-md:w-full max-md:bg-soft"
            onClick={() => signOut(others.map((s) => s.id))}
          >
            {t("signOutOthers")}
          </Button>
        )
      }
    >
      <ProblemsBox problems={isError ? [ts("errors.generic")] : problems} />
      {!data && !isError && <Skeleton className="h-32 rounded-md" />}
      {data && (
        // Reaches the card's edges on desktop. On mobile the last-active column moves under the
        // device's name.
        <div className="-mx-5 -mb-5 overflow-hidden rounded-b-2xl max-md:mx-0 max-md:-mb-2">
          <table className="w-full border-separate border-spacing-0 text-[13.5px]">
            <thead className="max-md:sr-only">
              <tr>
                <th scope="col" className={head}>
                  {t("device")}
                </th>
                <th scope="col" className={`${head} max-md:hidden`}>
                  {t("lastActive")}
                </th>
                <th scope="col" className={head}>
                  <span className="sr-only">{t("action")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="md:[&>tr:first-child>td]:border-t-0">
              <AnimatePresence initial={false}>
                {data.map((session) => {
                  const device = parseDevice(session.device);
                  const name = deviceName(device);
                  const Icon = device.mobile ? Smartphone : Monitor;
                  return (
                    <motion.tr
                      key={session.id}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                    >
                      <td className={cell}>
                        <span className="flex items-center gap-3">
                          <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-soft">
                            <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
                          </span>
                          <span className="min-w-0">
                            <b className="block font-semibold">{name}</b>
                            <span className="block text-[12.5px] text-text-label md:hidden">
                              {lastActive(session.lastUsedAt)}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className={`${cell} text-text-support max-md:hidden`}>
                        {session.current ? (
                          <b className="text-success-text">{t("thisDevice")}</b>
                        ) : (
                          lastActive(session.lastUsedAt)
                        )}
                      </td>
                      <td className={`${cell} text-end`}>
                        {session.current ? (
                          <StatusPill tone="navy" className="md:hidden">
                            {t("thisDevice")}
                          </StatusPill>
                        ) : (
                          <button
                            type="button"
                            aria-label={t("signOutName", { name })}
                            onClick={() => signOut([session.id])}
                            className="min-h-8 cursor-pointer text-[13px] font-bold whitespace-nowrap text-brand max-md:min-h-11"
                          >
                            {account("signOut")}
                          </button>
                        )}
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
