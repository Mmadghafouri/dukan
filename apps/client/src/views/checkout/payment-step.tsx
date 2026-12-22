"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, Clock, CreditCard, LockKeyhole } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Price } from "@/components/price";
import { formatPrice } from "@/i18n/format";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CardFields, CardPayment, useCardPay } from "@/modules/payments/card-payment";
import {
  CARD_MINIMUM_CENTS,
  defaultMethod,
  type Method,
  splitPayment,
} from "@/modules/checkout/split";
import { type Quote, useChosenAddress, useQuote } from "@/modules/checkout/use-checkout";
import { centsToDollars } from "@/modules/wallet/dollars";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import {
  card,
  CheckoutHead,
  Columns,
  MobileBar,
  pageClass,
  row,
  Summary,
  TrustCard,
  WithQuote,
} from "./parts";

const methods: Method[] = ["split", "card", "wallet"];

/** Step 4 (A v2 · Payment, M-Payment): discount code, then wallet, card or both, then Pay. */
export function PaymentStep() {
  const t = useTranslations("CheckoutPage");
  const router = useRouter();
  const { address, isPending } = useChosenAddress();
  const [code, setCode] = useState<string>();

  useEffect(() => {
    if (!isPending && !address) router.replace("/checkout/address");
  }, [isPending, address, router]);

  return (
    <main className={pageClass}>
      <CheckoutHead step="payment" title={t("paymentTitle")} sub={t("paymentSub")} />
      {/* The quote without the wallet: what the order costs; the split is worked out here */}
      <QuoteFor code={code}>
        {(quote) =>
          address && <Pay quote={quote} code={code} setCode={setCode} addressId={address.id} />
        }
      </QuoteFor>
    </main>
  );
}

function QuoteFor({ code, children }: { code?: string; children: (q: Quote) => React.ReactNode }) {
  const query = useQuote({ code, walletCents: 0 });
  // The plain quote is loaded first; the one with the code takes over once it is there
  return <WithQuote>{(plain) => children(query.data ?? plain)}</WithQuote>;
}

type PayProps = {
  quote: Quote;
  code?: string;
  setCode: (code?: string) => void;
  addressId: string;
};

function Pay({ quote, code, setCode, addressId }: PayProps) {
  const t = useTranslations("CheckoutPage");
  const locale = useLocale() as Locale;
  const balance = quote.wallet.balanceCents;
  const total = quote.totalCents;
  const [method, setMethod] = useState<Method>(() => defaultMethod(total, balance));
  const [walletText, setWalletText] = useState(() => centsToDollars(Math.min(balance, total)));
  const [problem, setProblem] = useState("");
  // The wallet alone is only offered while it covers the order (a code can change that)
  const current: Method =
    method === "wallet" && balance < total ? defaultMethod(total, balance) : method;
  const split = splitPayment(current, total, balance, walletText);
  const usesWallet = split.walletCents > 0;
  // Wallet and card with the whole total typed in is the wallet alone
  const usesCard = split.cardCents > 0;
  const price = (cents: number) => formatPrice(cents, locale);
  const splitProblem =
    split.problem && current === "split"
      ? t(`split.${split.problem}`, { balance: price(Math.min(balance, total)) })
      : "";

  const details: Record<
    Method,
    { title: string; sub: string; right: React.ReactNode; off: boolean }
  > = {
    split: {
      title: t("methods.split"),
      sub: t("methods.splitSub", { balance: price(balance) }),
      right: (
        <>
          <Price cents={split.walletCents} /> +{" "}
          <Price cents={current === "split" ? split.cardCents : total} />
        </>
      ),
      off: balance === 0,
    },
    card: {
      title: t("methods.card"),
      sub: t("methods.cardSub"),
      right: <Price cents={total} />,
      off: false,
    },
    wallet: {
      title: t("methods.wallet"),
      sub:
        balance >= total
          ? t("methods.walletSub", { balance: price(balance) })
          : t("methods.walletShort", { balance: price(balance) }),
      right: <Price cents={Math.min(balance, total)} />,
      off: balance < total,
    },
  };

  const summaryExtra = (
    <>
      {quote.discount && (
        <div className={row}>
          <span>{t("discountLine", { code: quote.discount.code })}</span>
          <b dir="ltr" className="text-ink tabular-nums">
            −{price(quote.discount.cents)}
          </b>
        </div>
      )}
      {usesWallet && (
        <div className={row}>
          <span>{t("fromWallet")}</span>
          <Price cents={split.walletCents} className="font-bold text-ink" />
        </div>
      )}
      {usesCard && (
        <div className={row}>
          <span>{t("byCard")}</span>
          <Price cents={split.cardCents} className="font-bold text-ink" />
        </div>
      )}
    </>
  );

  // Stripe's card fields live inside its provider; under $0.50 Pay is blocked anyway
  const inCard = usesCard;
  const body = (
    <PayBody
      {...{ quote, code, addressId, split, usesCard, usesWallet, inCard, problem, setProblem }}
      blocked={!!split.problem}
      summaryExtra={summaryExtra}
      codeBox={<CodeBox quote={quote} code={code} setCode={setCode} />}
    >
      {/* The code comes first on mobile and beside the summary on desktop */}
      <div className="md:hidden">
        <CodeBox quote={quote} code={code} setCode={setCode} />
      </div>
      <section aria-labelledby="pay-how" className={cn(card, "flex flex-col gap-3")}>
        <h2 id="pay-how" className="text-base font-extrabold md:text-xl md:tracking-[-0.02em]">
          <span className="md:hidden">{t("payment")}</span>
          <span className="max-md:hidden">{t("how")}</span>
        </h2>
        <div role="radiogroup" aria-label={t("how")} className="flex flex-col gap-2 md:gap-3">
          {methods.map((m) => {
            const d = details[m];
            const on = m === current;
            return (
              <div key={m} className="flex flex-col">
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-disabled={d.off}
                  onClick={() => {
                    if (d.off) return;
                    setMethod(m);
                    setProblem("");
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-[16px] p-3.5 text-start transition-[box-shadow,background-color] duration-(--duration-fast) md:gap-3.5 md:rounded-[14px] md:border md:bg-surface md:px-4.5 md:py-4",
                    on
                      ? "bg-brand-tint ring-2 ring-brand ring-inset md:border-brand md:bg-surface md:ring-1"
                      : "bg-page md:border-line-control",
                    d.off ? "cursor-default opacity-55" : "cursor-pointer",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex size-5.5 flex-none items-center justify-center rounded-full md:size-4.5",
                      on
                        ? "bg-brand text-surface md:border-[6px] md:border-brand md:bg-surface"
                        : "border-2 border-line-strong",
                    )}
                  >
                    {on && <Check className="size-3.5 md:hidden" strokeWidth={3} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] text-text-support">
                    <b className="text-[14.5px] text-ink">{d.title}</b>
                    {d.sub}
                  </span>
                  <b dir="ltr" className="text-sm whitespace-nowrap tabular-nums md:text-[15px]">
                    {d.right}
                  </b>
                </button>
                {/* Wallet and card: how much comes from the wallet (decided by the owner, 22 Dec 2026) */}
                {on && m === "split" && (
                  <label className="mt-2 flex flex-col gap-1.5 px-1 text-[12.5px] font-semibold text-text-body">
                    {t("walletAmount")}
                    <span className="flex items-center gap-2">
                      <Input
                        inputMode="decimal"
                        dir="ltr"
                        value={walletText}
                        onChange={(e) => {
                          setWalletText(e.target.value);
                          setProblem("");
                        }}
                        aria-invalid={!!splitProblem || undefined}
                        className="max-w-44 font-bold tabular-nums"
                      />
                      <span className="text-xs font-medium text-text-label">
                        {t("ofBalance", { balance: price(balance) })}
                      </span>
                    </span>
                    {splitProblem && (
                      <span role="alert" className="text-xs text-error-text">
                        {splitProblem}
                      </span>
                    )}
                  </label>
                )}
              </div>
            );
          })}
        </div>
        {usesCard && (
          <p className="flex items-start gap-2.5 rounded-[14px] bg-page px-3.5 py-3 text-[13px] text-text-body md:hidden">
            <CreditCard className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
            {t("cardMobile")}
          </p>
        )}
      </section>
    </PayBody>
  );

  return inCard ? (
    <CardPayment amountCents={Math.max(split.cardCents, CARD_MINIMUM_CENTS)}>{body}</CardPayment>
  ) : (
    body
  );
}

function CodeBox({
  quote,
  code,
  setCode,
}: {
  quote: Quote;
  code?: string;
  setCode: (c?: string) => void;
}) {
  const t = useTranslations("CheckoutPage");
  const locale = useLocale() as Locale;
  const [text, setText] = useState(code ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const applied = !!code && quote.discount?.code === code;

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    if (applied) {
      setCode(undefined);
      setText("");
      return setMessage(null);
    }
    const typed = text.trim().toUpperCase();
    if (!typed) return setMessage({ ok: false, text: t("enterCode") });
    setBusy(true);
    const { data, error } = await api.POST("/api/checkout/quote", {
      body: { code: typed, walletCents: 0 },
    });
    setBusy(false);
    if (!data?.discount) {
      // The server says why: expired, used up, minimum not reached…
      return setMessage({ ok: false, text: error?.error.message ?? t("badCode") });
    }
    setCode(typed);
    setMessage({
      ok: true,
      text: t("codeApplied", { code: typed, price: formatPrice(data.discount.cents, locale) }),
    });
  }

  return (
    <section aria-label={t("discount")} className={cn(card, "flex flex-col gap-3")}>
      <h2 className="text-base font-extrabold md:font-bold">{t("discount")}</h2>
      <form noValidate onSubmit={apply} className="flex gap-2">
        <Input
          aria-label={t("discount")}
          placeholder={t("codePlaceholder")}
          autoCapitalize="characters"
          value={text}
          disabled={applied}
          onChange={(e) => {
            setText(e.target.value);
            setMessage(null);
          }}
          className="flex-1 uppercase placeholder:normal-case"
        />
        <Button
          type="submit"
          variant="white"
          aria-busy={busy}
          className="min-w-24 max-md:h-13 max-md:bg-soft"
        >
          {applied ? t("remove") : t("apply")}
        </Button>
      </form>
      {message && (
        <span
          role="status"
          className={cn(
            "text-[13px] font-semibold",
            message.ok ? "text-success-text" : "text-error-text",
          )}
        >
          {message.text}
        </span>
      )}
    </section>
  );
}

type BodyProps = {
  quote: Quote;
  code?: string;
  addressId: string;
  split: { walletCents: number; cardCents: number };
  usesCard: boolean;
  usesWallet: boolean;
  inCard: boolean;
  blocked: boolean;
  problem: string;
  setProblem: (p: string) => void;
  summaryExtra: React.ReactNode;
  codeBox: React.ReactNode;
  children: React.ReactNode;
};

/** The step's columns and the Pay buttons; inside Stripe's provider when a card pays. */
function PayBody(props: BodyProps) {
  const t = useTranslations("CheckoutPage");
  const tl = useTranslations("Addresses");
  const locale = useLocale() as Locale;
  const { address } = useChosenAddress();
  const { quote, split, usesCard, usesWallet, problem, summaryExtra, children } = props;
  const { pay, busy } = usePay(props);
  const amount = usesCard ? split.cardCents : quote.totalCents;
  const payText =
    usesCard && usesWallet
      ? t("payByCard", { price: formatPrice(split.cardCents, locale) })
      : t("payPrice", { price: formatPrice(amount, locale) });
  const button = (className: string, text: React.ReactNode) => (
    <Button
      size="52"
      onClick={pay}
      disabled={props.blocked}
      aria-busy={busy}
      className={cn(
        className,
        "disabled:cursor-default disabled:opacity-50 aria-busy:cursor-wait aria-busy:opacity-70",
      )}
    >
      {text}
    </Button>
  );
  const problemBox = problem && (
    <p role="alert" className="rounded-md bg-error-tint px-3.5 py-3 text-[13.5px] text-error-text">
      {problem}
    </p>
  );

  return (
    <>
      <Columns
        aside={
          <>
            {props.codeBox}
            <Summary
              quote={quote}
              extra={summaryExtra}
              action={
                <>
                  {problemBox}
                  {button("text-[15px]", payText)}
                </>
              }
              note={
                address && (
                  <>
                    {tl("deliverTo", { label: tl(`labels.${address.label}`) })} ·{" "}
                    <Link href="/checkout/address" className="underline hover:text-brand">
                      {t("changeLower")}
                    </Link>
                  </>
                )
              }
            />
            <TrustCard />
          </>
        }
      >
        {children}
        {usesCard && (
          <section aria-labelledby="card-title" className={cn(card, "flex flex-col gap-3")}>
            <h2 id="card-title" className="text-base font-extrabold md:text-lg">
              {t("cardTitle")}
            </h2>
            {props.inCard && <CardFields />}
          </section>
        )}
        <div className="md:hidden">
          <Summary quote={quote} extra={summaryExtra} mobileTitle />
        </div>
        <p className="flex items-center gap-2.5 text-[13px] text-text-body max-md:px-1 md:rounded-[16px] md:border md:border-line-card md:bg-surface md:px-5 md:py-4">
          <Clock className="size-4 flex-none md:hidden" strokeWidth={1.8} aria-hidden />
          <LockKeyhole className="size-4 flex-none max-md:hidden" strokeWidth={1.8} aria-hidden />
          <span>{t.rich("held", { b: (chunks) => <b>{chunks}</b> })}</span>
        </p>
        <div className="md:hidden">{problemBox}</div>
      </Columns>
      <MobileBar
        label={
          usesCard && usesWallet
            ? t("byCardAfter", { price: formatPrice(split.walletCents, locale) })
            : usesCard
              ? t("byCard")
              : t("fromWallet")
        }
        cents={amount}
      >
        {button(
          "min-w-41 rounded-[16px]",
          <>
            <LockKeyhole className="size-4.5" strokeWidth={2} aria-hidden />
            {t("payNow")}
          </>,
        )}
      </MobileBar>
    </>
  );
}

/** Pay: the wallet alone places the order at once; with a card, Stripe confirms it first. */
function usePay({ code, addressId, split, usesCard, inCard, setProblem }: BodyProps) {
  const t = useTranslations("CheckoutPage");
  const router = useRouter();
  const queryClient = useQueryClient();
  const card = useCardPayOrNull(inCard);
  const [busy, setBusy] = useState(false);
  const body = { addressId, code, walletCents: split.walletCents };

  const problemFor = (err?: { error?: { code?: string; message?: string } }) => {
    const known = [
      "out_of_stock",
      "insufficient_funds",
      "card_minimum",
      "cart_empty",
      "payments_off",
    ];
    const c = err?.error?.code ?? "";
    return known.includes(c) ? t(`errors.${c}`) : (err?.error?.message ?? t("errors.failed"));
  };
  const done = () => {
    // The order is placed or failed: the cart, the wallet and the quote change
    void queryClient.invalidateQueries({ queryKey: ["cart"] });
    void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    void queryClient.invalidateQueries({ queryKey: ["quote"] });
  };

  async function pay() {
    if (busy || card?.busy) return;
    setProblem("");
    setBusy(true);
    try {
      if (!usesCard) {
        const { data, error } = await api.POST("/api/checkout/pay", { body });
        if (!data || !("orderNumber" in data)) return setProblem(problemFor(error));
        done();
        return router.push(`/checkout/result?order=${data.orderNumber}`);
      }
      if (!card) return;
      const result = await card.pay(async () => {
        const { data, error } = await api.POST("/api/checkout/pay", { body });
        if (data && "clientSecret" in data) return data;
        setProblem(problemFor(error));
        return null;
      });
      if (result.ok) {
        done();
        return router.push(`/checkout/result?pi=${result.paymentIntentId}`);
      }
      // Give the held stock back now, not after 15 minutes (Stripe sends no event when the
      // card fails before it is charged); it stays held if the payment went through after all
      if (result.paymentIntentId) {
        await api.POST("/api/checkout/release", {
          body: { paymentIntentId: result.paymentIntentId },
        });
      }
      if (result.declined) {
        done();
        const reason = result.message ? `&reason=${encodeURIComponent(result.message)}` : "";
        return router.push(`/checkout/result?failed=1${reason}`);
      }
      if (result.message) setProblem(result.message);
    } finally {
      setBusy(false);
    }
  }

  return { pay, busy: busy || !!card?.busy };
}

// useCardPay needs Stripe's provider, which wraps the step only while `inCard`. The flag and the
// provider change together, and the provider changes the root element, so the step remounts and
// the hook order stays the same for each mount.
function useCardPayOrNull(inCard: boolean) {
  // eslint-disable-next-line react-hooks/rules-of-hooks -- see above
  return inCard ? useCardPay() : null;
}
