"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, Field, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatEur, parseEuroToCents } from "@/lib/money";

/** Cancel / refund / reconcile — all enforced again server-side (role, MFA, amount limits). */
export function OrderAdminActions({
  orderId,
  paymentId,
  refundableCents,
  canCancel,
  canRefund,
  pendingRefundIds,
}: {
  orderId: string;
  paymentId: string | null;
  refundableCents: number;
  canCancel: boolean;
  canRefund: boolean;
  pendingRefundIds: string[];
}) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function call(key: string, url: string, body?: unknown, success = "Fait") {
    setBusy(key);
    const res = await fetch(url, { method: "POST", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    setBusy(null);
    const data = res ? await res.json().catch(() => ({})) : {};
    toast(res?.ok ? success : `Refusé : ${data.error ?? "erreur réseau"}`, res?.ok ? "success" : "error");
    router.refresh();
  }

  return (
    <Card className="space-y-4 p-5 text-sm">
      <h2 className="font-semibold">Actions</h2>
      {canRefund && paymentId && refundableCents > 0 ? (
        <form
          className="space-y-2"
          action={(form) => {
            const cents = parseEuroToCents(String(form.get("amount") ?? ""));
            if (cents === null || cents <= 0 || cents > refundableCents) return toast("Montant invalide", "error");
            if (!window.confirm(`Rembourser ${formatEur(cents)} ?`)) return;
            void call("refund", "/api/admin/refunds", { paymentId, amountCents: cents, reason: String(form.get("reason") ?? "") }, "Remboursement demandé");
          }}
        >
          <Field label={`Remboursement (max. ${formatEur(refundableCents)})`} htmlFor="amount">
            <Input id="amount" name="amount" inputMode="decimal" defaultValue={(refundableCents / 100).toFixed(2).replace(".", ",")} />
          </Field>
          <Input name="reason" placeholder="Motif" required minLength={3} maxLength={300} aria-label="Motif" />
          <Button type="submit" size="sm" variant="secondary" loading={busy === "refund"}>
            Rembourser
          </Button>
        </form>
      ) : null}
      {canCancel ? (
        <Button
          size="sm"
          variant="danger"
          loading={busy === "cancel"}
          onClick={() => {
            const reason = window.prompt("Motif de l'annulation (le montant restant sera remboursé) :");
            if (reason && reason.trim().length >= 3) void call("cancel", `/api/admin/orders/${orderId}/cancel`, { reason, refund: true }, "Commande annulée");
          }}
        >
          Annuler la commande
        </Button>
      ) : null}
      {paymentId ? (
        <Button size="sm" variant="ghost" loading={busy === "reconcile"} onClick={() => void call("reconcile", `/api/admin/payments/${paymentId}/reconcile`, undefined, "Synchronisé avec Stripe")}>
          Resynchroniser avec Stripe
        </Button>
      ) : null}
      {pendingRefundIds.map((id) => (
        <Button key={id} size="sm" variant="ghost" loading={busy === id} onClick={() => void call(id, `/api/admin/refunds/${id}/retry`, undefined, "Remboursement relancé")}>
          Relancer le remboursement en attente
        </Button>
      ))}
    </Card>
  );
}
