"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Appearance } from "@stripe/stripe-js";
import { CreditCard } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
// Loaded once, the first time a card form shows
let stripePromise: ReturnType<typeof loadStripe> | null = null;
const getStripe = () => (key ? (stripePromise ??= loadStripe(key)) : null);

// Stripe draws the card fields in its own frame, so it gets the token values, not var(...)
function appearance(): Appearance {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    theme: "stripe",
    variables: {
      colorPrimary: v("--color-ink"),
      colorDanger: v("--color-error-text"),
      colorText: v("--color-ink"),
      colorTextSecondary: v("--color-text-label"),
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      borderRadius: "12px",
    },
    rules: { ".Input": { borderColor: v("--color-line-control"), boxShadow: "none" } },
  };
}

/**
 * Stripe's Payment Element inside our page, before any PaymentIntent exists (deferred intent):
 * the buyer types the card, then `useCardPay` creates the payment on our server and confirms it.
 * Cards only, like the server's PaymentIntents (no method that leaves the page); a card that asks
 * for 3D Secure gets Stripe's own pop-up.
 */
export function CardPayment({
  amountCents,
  children,
}: {
  amountCents: number;
  children: React.ReactNode;
}) {
  const t = useTranslations("Payment");
  const locale = useLocale();
  const stripe = getStripe();
  const [look] = useState(appearance);
  if (!stripe) {
    return (
      <p
        role="alert"
        className="rounded-md bg-error-tint px-3.5 py-3 text-[13.5px] text-error-text"
      >
        {t("cardsOff")}
      </p>
    );
  }
  return (
    <Elements
      stripe={stripe}
      options={{
        mode: "payment",
        amount: amountCents,
        currency: "usd",
        allowedPaymentMethodTypes: ["card"],
        appearance: look,
        fonts: [
          { cssSrc: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700" },
        ],
        locale: locale === "ar" ? "ar" : "en",
      }}
    >
      {children}
    </Elements>
  );
}

/** The card fields with the test-card hint. Inside CardPayment. */
export function CardFields() {
  const t = useTranslations("Payment");
  return (
    <div className="flex flex-col gap-3">
      <PaymentElement
        options={{ layout: "tabs", wallets: { applePay: "never", googlePay: "never" } }}
      />
      <p className="flex items-start gap-2.5 rounded-md bg-page px-3.5 py-3 text-[13px] text-text-body">
        <CreditCard className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
        <span>
          {t.rich("testCard", {
            card: () => (
              <b dir="ltr" className="whitespace-nowrap text-ink tabular-nums">
                4242 4242 4242 4242
              </b>
            ),
          })}
        </span>
      </p>
    </div>
  );
}

// `declined`: Stripe refused the card after the payment was created (not a typing mistake);
// `paymentIntentId` is there whenever a payment was created, so its hold can be given back
export type CardResult =
  | { ok: true; paymentIntentId: string }
  | { ok: false; message?: string; declined?: boolean; paymentIntentId?: string };

/**
 * Checks the card, asks our server for the PaymentIntent (`start`), then confirms it with Stripe
 * without leaving the page. `message` is Stripe's own words for a declined or wrong card.
 */
export function useCardPay() {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  async function pay(
    start: () => Promise<{ clientSecret: string; paymentIntentId: string } | null>,
  ): Promise<CardResult> {
    if (!stripe || !elements || busy) return { ok: false };
    setBusy(true);
    try {
      const checked = await elements.submit();
      if (checked.error) return { ok: false, message: checked.error.message };
      const intent = await start();
      if (!intent) return { ok: false };
      const { paymentIntentId } = intent;
      try {
        const { error } = await stripe.confirmPayment({
          elements,
          clientSecret: intent.clientSecret,
          redirect: "if_required",
          confirmParams: { return_url: window.location.href },
        });
        return error
          ? { ok: false, message: error.message, declined: true, paymentIntentId }
          : { ok: true, paymentIntentId };
      } catch {
        // Lost connection or Stripe.js failed: the payment may be unfinished
        return { ok: false, paymentIntentId };
      }
    } finally {
      setBusy(false);
    }
  }

  return { pay, busy, ready: !!stripe && !!elements };
}
