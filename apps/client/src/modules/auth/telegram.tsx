import Script from "next/script";

type TelegramResult = { id_token?: string; error?: string };

declare global {
  interface Window {
    // Telegram Login (core.telegram.org/bots/telegram-login): opens oauth.telegram.org, which
    // confirms in the Telegram app the visitor already has, and calls back with a signed id_token
    Telegram?: {
      Login: {
        auth: (
          o: { client_id: number; scope?: string[] },
          cb: (result: TelegramResult) => void,
        ) => void;
      };
    };
  }
}

const TELEGRAM_BOT_ID = process.env.NEXT_PUBLIC_TELEGRAM_BOT_ID;

/** Render on any page that calls `openTelegram`. */
export function TelegramScript() {
  if (!TELEGRAM_BOT_ID) return null;
  return <Script src="https://oauth.telegram.org/js/telegram-login.js?6" strategy="lazyOnload" />;
}

/**
 * Opens Telegram's popup; false when it is not set up or not loaded. Call it straight from the
 * click, or the browser blocks the popup.
 */
export function openTelegram(onLogin: (body: { id_token: string }) => void) {
  const login = window.Telegram?.Login;
  if (!TELEGRAM_BOT_ID || !login) return false;
  login.auth({ client_id: Number(TELEGRAM_BOT_ID), scope: ["profile"] }, ({ id_token }) => {
    if (id_token) onLogin({ id_token });
  });
  return true;
}
