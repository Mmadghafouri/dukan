import Script from "next/script";

type TelegramUser = { id: number; first_name: string; auth_date: number; hash: string };

declare global {
  interface Window {
    // Legacy Login Widget script: opens Telegram's popup and calls back with the signed user data
    Telegram?: {
      Login: { auth: (o: { bot_id: string }, cb: (user: TelegramUser | false) => void) => void };
    };
  }
}

const TELEGRAM_BOT_ID = process.env.NEXT_PUBLIC_TELEGRAM_BOT_ID;

/** Render on any page that calls `openTelegram`. */
export function TelegramScript() {
  if (!TELEGRAM_BOT_ID) return null;
  return <Script src="https://telegram.org/js/telegram-widget.js?22" strategy="lazyOnload" />;
}

/**
 * Opens Telegram's popup; false when it is not set up or not loaded. Call it straight from the
 * click, or the browser blocks the popup.
 */
export function openTelegram(onUser: (user: TelegramUser) => void) {
  const login = window.Telegram?.Login;
  if (!TELEGRAM_BOT_ID || !login) return false;
  login.auth({ bot_id: TELEGRAM_BOT_ID }, (user) => {
    if (user) onUser(user);
  });
  return true;
}
