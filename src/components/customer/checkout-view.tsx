"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe, type Appearance } from "@stripe/stripe-js";
import { Elements, ExpressCheckoutElement, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Lock, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/client";
import { formatEur } from "@/lib/money";
import { localized } from "@/features/menu/types";
import { lineKey } from "@/features/cart/cart-model";
import { checkoutAttemptKey, clearCheckoutAttempt, rememberOrder, tokenFor } from "@/features/orders/order-store";
import { useCart } from "./cart-provider";
import { NOTE_KEY } from "./cart-view";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

const appearance: Appearance = {
  theme: "flat",
  variables: {
    colorPrimary: "#241811",
    colorBackground: "#ffffff",
    colorText: "#1c1a18",
    colorDanger: "#c8553d",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "12px",
    spacingUnit: "4px",
  },
  rules: { ".Input": { boxShadow: "0 0 0 1px rgba(36,24,17,0.1)" }, ".Input:focus": { boxShadow: "0 0 0 2px rgba(122,106,224,0.55)" } },
};

type Created = { orderId: string; orderNumber: number; accessToken: string; totalCents: number; clientSecret: string | null; paymentUnavailable: boolean };

/**
 * Checkout: creates the order on the server (authoritative price), then confirms payment with
 * Stripe Elements. Success here only means "submitted": the order page waits for the webhook.
 */
export function CheckoutView({ tableNumber }: { tableNumber: number | null }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { lines, mode, hydrated, count } = useCart();
  const [created, setCreated] = useState<Created | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const fingerprint = useMemo(() => lines.map((l) => `${lineKey(l)}x${l.quantity}`).join(";") + `|${mode}`, [lines, mode]);

  const createOrder = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      let note = "";
      try {
        note = sessionStorage.getItem(NOTE_KEY) ?? "";
      } catch {
        /* ignore */
      }
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": checkoutAttemptKey(fingerprint) },
        body: JSON.stringify({
          type: mode,
          locale,
          customerNote: note.trim() || undefined,
          lines: lines.map((l) => ({ productSlug: l.productSlug, variantKey: l.variantKey ?? null, options: l.options ?? {}, quantity: l.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "generic");
        return;
      }
      rememberOrder({ id: data.orderId, token: data.accessToken, number: data.orderNumber, createdAt: new Date().toISOString() });
      setCreated(data);
    } catch {
      setError("generic");
    } finally {
      setBusy(false);
    }
  }, [fingerprint, lines, locale, mode]);

  const retryIntent = useCallback(async () => {
    if (!created) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Order-Token": tokenFor(created.orderId) ?? created.accessToken },
        body: JSON.stringify({ orderId: created.orderId }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "generic");
      else setCreated({ ...created, clientSecret: data.clientSecret, paymentUnavailable: false });
    } finally {
      setBusy(false);
    }
  }, [created]);

  useEffect(() => {
    if (!hydrated || started.current) return;
    if (count === 0 || !mode) {
      router.replace("/cart");
      return;
    }
    started.current = true;
    void createOrder();
  }, [hydrated, count, mode, router, createOrder]);

  const message = error ? (t(`errors.${error}` as never) === `errors.${error}` ? t("errors.generic") : t(`errors.${error}` as never)) : null;

  return (
    <div className="mx-auto grid max-w-4xl gap-8 pb-16 pt-6 md:grid-cols-[1fr_340px]">
      <section>
        <h1 className="display mb-6 text-4xl text-espresso-900">{t("checkout.title")}</h1>
        {message ? (
          <Card className="mb-4 flex items-start gap-3 p-4 text-sm text-charcoal-900 ring-ember-500/30">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-ember-500" />
            <div className="flex-1">
              <p>{message}</p>
              <Button variant="secondary" size="sm" className="mt-3" loading={busy} onClick={created ? retryIntent : createOrder}>
                {t("checkout.retry")}
              </Button>
            </div>
          </Card>
        ) : null}
        {!created && !error ? (
          <div className="space-y-3" aria-busy>
            <p className="text-sm text-charcoal-500">{t("checkout.creating")}</p>
            <Skeleton className="h-14" />
            <Skeleton className="h-48" />
          </div>
        ) : null}
        {created?.paymentUnavailable && !error ? (
          <Card className="p-4 text-sm">
            <p>{t("errors.PAYMENT_PROVIDER_UNAVAILABLE")}</p>
            <Button variant="secondary" size="sm" className="mt-3" loading={busy} onClick={retryIntent}>
              {t("checkout.retry")}
            </Button>
          </Card>
        ) : null}
        {created?.clientSecret && stripePromise ? (
          <Elements stripe={stripePromise} options={{ clientSecret: created.clientSecret, appearance, locale }}>
            <PaymentForm orderId={created.orderId} totalCents={created.totalCents} fingerprint={fingerprint} />
          </Elements>
        ) : null}
      </section>

      <aside>
        <Card className="space-y-3 p-5 text-sm md:sticky md:top-24">
          <p className="font-semibold">{t("checkout.summary")}</p>
          <p className="text-charcoal-500">{mode === "DINE_IN" && tableNumber ? t("checkout.dineInAt", { n: tableNumber }) : t("checkout.takeaway")}</p>
          <ul className="space-y-1.5 border-t hairline pt-3">
            {lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-2">
                <span>
                  {l.quantity} × {l.product ? localized(l.product, locale) : l.productSlug}
                </span>
                <span className="tabular text-charcoal-500">{l.unitPriceCents !== null ? formatEur(l.unitPriceCents * l.quantity, locale) : "—"}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between border-t hairline pt-3">
            <span className="font-semibold">{t("cart.total")}</span>
            <span className="tabular display text-2xl">{created ? formatEur(created.totalCents, locale) : "…"}</span>
          </div>
        </Card>
      </aside>
    </div>
  );
}

function PaymentForm({ orderId, totalCents, fingerprint }: { orderId: string; totalCents: number; fingerprint: string }) {
  const { t, locale } = useI18n();
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const { dispatch } = useCart();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = useCallback(async () => {
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError(null);
    const { error: stripeError } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/order/${orderId}` },
      redirect: "if_required",
    });
    if (stripeError) {
      // Card declined, authentication failed… The order stays payable: the customer can retry.
      setError(stripeError.message ?? t("errors.generic"));
      setSubmitting(false);
      return;
    }
    // Submitted. The order becomes PAID only when Stripe's signed webhook arrives.
    dispatch({ type: "clear" });
    clearCheckoutAttempt(fingerprint);
    try {
      sessionStorage.removeItem(NOTE_KEY);
    } catch {
      /* ignore */
    }
    router.replace(`/order/${orderId}`);
  }, [stripe, elements, orderId, router, dispatch, fingerprint, t]);

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-charcoal-500">{t("checkout.express")}</p>
        <ExpressCheckoutElement onConfirm={() => void confirm()} options={{ buttonHeight: 48, buttonType: { applePay: "buy", googlePay: "buy" } }} />
      </div>
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-charcoal-500">{t("checkout.payWith")}</p>
        <Card className="p-4">
          <PaymentElement options={{ layout: "tabs", wallets: { applePay: "never", googlePay: "never" } }} />
        </Card>
      </div>
      {error ? (
        <p className="text-sm text-ember-500" role="alert">
          {error}
        </p>
      ) : null}
      <Button size="lg" className="w-full" disabled={!stripe || !elements} loading={submitting} onClick={() => void confirm()}>
        {submitting ? t("checkout.processing") : t("checkout.pay", { price: formatEur(totalCents, locale) })}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-charcoal-500">
        <Lock className="size-3.5" /> {t("checkout.secure")}
      </p>
    </div>
  );
}
