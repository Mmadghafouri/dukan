"use client";

import { KeyRound, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { GoogleIcon, TelegramIcon } from "@/components/brand-icons";
import { api } from "@/lib/api";
import { openTelegram, TelegramScript } from "@/modules/auth/telegram";
import { useAuthForm } from "@/modules/auth/use-auth-form";
import type { Profile } from "@/modules/auth/use-profile";
import { Button } from "@/ui/button";
import { ProblemsBox } from "@/ui/field";
import { StatusPill } from "@/ui/status-pill";
import { Card } from "./card";

function Row({
  icon,
  name,
  text,
  children,
}: {
  icon: React.ReactNode;
  name: string;
  text: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="flex min-h-15 items-center gap-3.5 border-t border-line-divider py-3 max-md:gap-3 max-md:py-2">
      <span className="flex size-9.5 flex-none items-center justify-center rounded-sm bg-soft">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-sm">{name}</b>
        <span className="block truncate text-[12.5px] text-text-label">{text}</span>
      </span>
      {children}
    </li>
  );
}

const action = "h-10 min-w-28 px-4 text-[13.5px] max-md:bg-soft";

export function MethodsCard({
  profile,
  save,
}: {
  profile: Profile;
  save: (profile: Profile) => void;
}) {
  const t = useTranslations("Profile");
  const ts = useTranslations("SignIn");
  const { busy, problems, setProblems, problemFor, run } = useAuthForm();
  const { email } = profile.user;

  function unlink(provider: "google" | "telegram") {
    run(async () => {
      const { data, error } = await api.DELETE("/api/me/{provider}", {
        params: { path: { provider } },
      });
      if (error) return setProblems([problemFor(error)]);
      save(data);
    });
  }

  function linkTelegram() {
    const opened = openTelegram((user) =>
      run(async () => {
        const { data, error } = await api.POST("/api/me/telegram", { body: user });
        if (error) return setProblems([problemFor(error)]);
        save(data);
      }),
    );
    if (!opened) setProblems([ts("errors.telegram_off")]);
  }

  const status = (on: boolean) => (on ? t("connected") : t("notConnected"));
  const unlinkButton = (provider: "google" | "telegram", name: string) => (
    <Button
      variant="white"
      className={action}
      aria-busy={busy}
      aria-label={t("disconnectName", { name })}
      onClick={() => unlink(provider)}
    >
      {t("disconnect")}
    </Button>
  );

  return (
    <Card title={t("methods")} text={t("methodsText")}>
      <TelegramScript />
      <ul className="-mb-3 flex flex-col max-md:-mb-2">
        <Row
          icon={<KeyRound className="size-4.5" strokeWidth={1.8} aria-hidden />}
          name={t("emailPassword")}
          text={email ? <bdi dir="ltr">{email}</bdi> : t("addEmailFirst")}
        >
          <StatusPill tone={profile.hasPassword ? "green" : "grey"}>
            {profile.hasPassword ? t("on") : t("off")}
          </StatusPill>
        </Row>
        <Row
          icon={<Mail className="size-4.5" strokeWidth={1.8} aria-hidden />}
          name={t("emailCode")}
          text={email ? t("emailCodeText") : t("addEmailFirst")}
        >
          <StatusPill tone={email ? "green" : "grey"}>
            {email ? t("alwaysOn") : t("off")}
          </StatusPill>
        </Row>
        <Row icon={<GoogleIcon className="size-4.5" />} name="Google" text={status(profile.google)}>
          {profile.google ? (
            unlinkButton("google", "Google")
          ) : (
            // A full page load: the server sends the browser on to Google and back here
            <form action="/api/auth/google">
              <input type="hidden" name="link" value="1" />
              <Button
                type="submit"
                variant="white"
                className={action}
                aria-label={t("connectName", { name: "Google" })}
              >
                {t("connect")}
              </Button>
            </form>
          )}
        </Row>
        <Row
          icon={<TelegramIcon className="size-4.5" />}
          name="Telegram"
          text={status(profile.telegram)}
        >
          {profile.telegram ? (
            unlinkButton("telegram", "Telegram")
          ) : (
            <Button
              variant="white"
              className={action}
              aria-label={t("connectName", { name: "Telegram" })}
              onClick={linkTelegram}
            >
              {t("connect")}
            </Button>
          )}
        </Row>
      </ul>
      <ProblemsBox problems={problems} />
    </Card>
  );
}
