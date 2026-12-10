"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, LayoutGroup } from "framer-motion";
import { Volume2, VolumeX, Wifi, WifiOff, RefreshCw, AlertTriangle, Armchair, ShoppingBag, ExternalLink, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, StatusDot } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { useKitchenFeed } from "@/hooks/use-kitchen-feed";
import { useChime } from "@/hooks/use-chime";
import { formatParisTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { formatCollectionNumber } from "@/features/orders/estimate";
import type { KitchenOrder } from "@/services/order-service";

const COLUMNS = [
  { status: "PAID", title: "Nouvelles", next: "ACCEPTED", action: "Accepter", tone: "violet" },
  { status: "ACCEPTED", title: "Acceptées", next: "PREPARING", action: "Préparer", tone: "amber" },
  { status: "PREPARING", title: "En préparation", next: "READY", action: "Prête", tone: "amber" },
  { status: "READY", title: "Prêtes", next: "COMPLETED", action: "", tone: "matcha" },
  { status: "COMPLETED", title: "Terminées", next: null, action: "", tone: "neutral" },
] as const;

type Filter = "ALL" | "DINE_IN" | "TAKEAWAY";

function minutesSince(iso: string | null, now: number): number {
  return iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000)) : 0;
}

export function KitchenBoard({ initialOrders, staffName, canCancel, isManager }: { initialOrders: KitchenOrder[]; staffName: string; canCancel: boolean; isManager: boolean }) {
  const toast = useToast();
  const chime = useChime();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [cancelling, setCancelling] = useState<KitchenOrder | null>(null);

  const { orders, setOrders, status, lastSync, refresh } = useKitchenFeed(initialOrders, (o) => {
    chime.play();
    toast(`Nouvelle commande n° ${o.orderNumber}`, "info");
    setFlash((f) => new Set(f).add(o.id));
    setTimeout(() => {
  setFlash((f) => {
    const next = new Set(f);
    next.delete(o.id);
    return next;
  });
}, 6000);
  });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const visible = useMemo(() => orders.filter((o) => filter === "ALL" || o.type === filter), [orders, filter]);

  async function advance(order: KitchenOrder, to: KitchenOrder["status"]) {
    setBusy(order.id);
    // Optimistic move; rolled back if the server refuses.
    const previous = orders;
    setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, status: to } : o)));
    const res = await fetch(`/api/kitchen/orders/${order.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to }) }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setOrders(previous);
      const body = res ? await res.json().catch(() => ({})) : {};
      toast(body.error === "ORDER_CHANGED_CONCURRENTLY" ? "Commande modifiée sur un autre écran" : "Action refusée", "error");
    }
    void refresh();
  }

  async function reportUnavailable(itemId: string) {
    const res = await fetch(`/api/kitchen/items/${itemId}/unavailable`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }).catch(() => null);
    toast(res?.ok ? "Produit signalé indisponible — un responsable est prévenu" : "Signalement impossible", res?.ok ? "success" : "error");
    void refresh();
  }

  async function cancel(order: KitchenOrder, reason: string) {
    const res = await fetch(`/api/admin/orders/${order.id}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason, refund: true }) }).catch(() => null);
    toast(res?.ok ? "Commande annulée et remboursée" : "Annulation impossible", res?.ok ? "success" : "error");
    setCancelling(null);
    void refresh();
  }

  const counts = Object.fromEntries(COLUMNS.map((c) => [c.status, visible.filter((o) => o.status === c.status).length]));

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b hairline bg-cream-50/90 px-5 py-3 backdrop-blur">
        <span className="display text-2xl font-semibold text-espresso-900">BUNA · Cuisine</span>
        <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs ring-1 ring-espresso-900/10" title={`Synchronisé ${formatParisTime(lastSync)}`}>
          {status === "offline" ? <WifiOff className="size-3.5 text-ember-500" /> : <Wifi className="size-3.5 text-matcha-700" />}
          <StatusDot tone={status === "live" ? "matcha" : status === "polling" ? "amber" : "ember"} pulse={status === "live"} />
          {status === "live" ? "Temps réel" : status === "polling" ? "Actualisation auto" : "Hors ligne — reconnexion…"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-full bg-white p-1 ring-1 ring-espresso-900/10" role="radiogroup" aria-label="Filtre">
            {(["ALL", "DINE_IN", "TAKEAWAY"] as const).map((f) => (
              <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)} className={cn("rounded-full px-3 py-1.5 text-sm transition", filter === f ? "bg-espresso-900 text-cream-50" : "text-charcoal-700")}>
                {f === "ALL" ? "Tout" : f === "DINE_IN" ? "Sur place" : "À emporter"}
              </button>
            ))}
          </div>
          <Button variant={chime.enabled ? "secondary" : "matcha"} size="sm" onClick={() => void chime.enable()}>
            {chime.enabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            {chime.enabled ? "Son activé" : "Activer le son"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void refresh()} aria-label="Actualiser">
            <RefreshCw className="size-4" />
          </Button>
          {isManager ? (
            <Link href="/admin" className="rounded-full px-3 py-2 text-sm text-charcoal-700 hover:bg-espresso-900/5">
              Admin
            </Link>
          ) : null}
          <span className="hidden text-sm text-charcoal-500 lg:inline">{staffName}</span>
        </div>
      </header>

      <LayoutGroup>
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-x-auto p-3 md:grid-cols-5">
          {COLUMNS.map((col) => (
            <section key={col.status} className="flex min-h-0 min-w-[260px] flex-col rounded-2xl bg-cream-50/70 ring-1 ring-espresso-900/[0.05]" aria-label={col.title}>
              <h2 className="flex items-center justify-between px-4 pb-2 pt-3 text-sm font-semibold text-charcoal-700">
                {col.title}
                <span className="tabular rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-espresso-900/10">{counts[col.status]}</span>
              </h2>
              <div className="flex-1 space-y-2.5 overflow-y-auto px-2.5 pb-3">
                <AnimatePresence initial={false}>
                  {visible
                    .filter((o) => o.status === col.status)
                    .map((o) => {
                      const waited = minutesSince(o.paidAt, now);
                      const late = o.estimatedReadyAt && now > new Date(o.estimatedReadyAt).getTime() && col.status !== "COMPLETED" && col.status !== "READY";
                      return (
                        <motion.article
                          key={o.id}
                          layout
                          layoutId={o.id}
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className={cn(
                            "rounded-xl bg-white p-3.5 shadow-soft ring-1 ring-espresso-900/[0.07]",
                            flash.has(o.id) && "ring-2 ring-violet-500",
                            o.needsAttention && "ring-2 ring-ember-500/60",
                            col.status === "COMPLETED" && "opacity-60",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="display tabular text-2xl leading-none">n° {o.orderNumber}</p>
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {o.type === "DINE_IN" ? (
                                  <Badge tone="matcha">
                                    <Armchair className="size-3" /> Table {o.tableNumber}
                                  </Badge>
                                ) : (
                                  <Badge tone="violet">
                                    <ShoppingBag className="size-3" /> {o.collectionNumber ? formatCollectionNumber(o.collectionNumber) : "Emporter"}
                                  </Badge>
                                )}
                                {o.paymentStatus === "SUCCEEDED" ? <Badge>Payé</Badge> : <Badge tone="ember">Paiement {o.paymentStatus}</Badge>}
                              </div>
                            </div>
                            <div className="text-right text-xs text-charcoal-500">
                              <p className={cn("tabular font-semibold", late ? "text-ember-500" : waited >= 10 ? "text-amber-500" : "text-charcoal-700")}>{waited} min</p>
                              <p>{o.paidAt ? formatParisTime(new Date(o.paidAt)) : ""}</p>
                              {o.estimatedReadyAt ? <p>→ {formatParisTime(new Date(o.estimatedReadyAt))}</p> : null}
                            </div>
                          </div>

                          {o.needsAttention ? (
                            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-ember-500/10 p-2 text-xs text-ember-500">
                              <AlertTriangle className="mt-px size-3.5 shrink-0" /> {o.attentionReason}
                            </p>
                          ) : null}

                          <ul className="mt-3 space-y-2 border-t hairline pt-2.5">
                            {o.items.map((i) => (
                              <li key={i.id} className="group text-sm">
                                <div className="flex items-start justify-between gap-2">
                                  <p className={cn("font-medium", i.unavailable && "line-through opacity-50")}>
                                    <span className="tabular mr-1.5 inline-grid size-5 place-items-center rounded bg-espresso-900 text-xs text-cream-50">{i.quantity}</span>
                                    {i.name}
                                    {i.variant ? <span className="text-charcoal-500"> · {i.variant}</span> : null}
                                  </p>
                                  {!i.unavailable && col.status !== "COMPLETED" ? (
                                    <button onClick={() => void reportUnavailable(i.id)} className="shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] text-charcoal-500 opacity-60 hover:bg-ember-500/10 hover:text-ember-500 group-hover:opacity-100" title="Signaler indisponible">
                                      <Ban className="size-3.5" />
                                    </button>
                                  ) : null}
                                </div>
                                {i.options.length ? <p className="pl-7 text-xs text-charcoal-700">{i.options.join(" · ")}</p> : null}
                                {!i.allergensVerified ? (
                                  <p className="pl-7 text-[0.7rem] text-amber-500">Allergènes non vérifiés</p>
                                ) : i.allergens.length ? (
                                  <p className="pl-7 text-[0.7rem] font-semibold text-ember-500">⚠ {i.allergens.map((a) => a.code).join(", ")}</p>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                          {o.customerNote ? <p className="mt-2 rounded-lg bg-cream-100 p-2 text-xs italic text-charcoal-700">« {o.customerNote} »</p> : null}

                          <div className="mt-3 flex items-center gap-2">
                            {col.next ? (
                              <Button
                                size="sm"
                                className="flex-1"
                                variant={col.status === "READY" ? "matcha" : "primary"}
                                loading={busy === o.id}
                                onClick={() => void advance(o, col.next!)}
                              >
                                {col.status === "READY" ? (o.type === "DINE_IN" ? "Servie à table" : "Retirée") : col.action}
                              </Button>
                            ) : null}
                            <Link href={`/kitchen/orders/${o.id}`} className="grid size-9 place-items-center rounded-full text-charcoal-500 hover:bg-cream-100" aria-label="Détail">
                              <ExternalLink className="size-4" />
                            </Link>
                            {canCancel && col.status !== "COMPLETED" ? (
                              <button onClick={() => setCancelling(o)} className="rounded-full px-2 py-1 text-xs text-charcoal-500 hover:bg-ember-500/10 hover:text-ember-500">
                                Annuler
                              </button>
                            ) : null}
                          </div>
                        </motion.article>
                      );
                    })}
                </AnimatePresence>
              </div>
            </section>
          ))}
        </div>
      </LayoutGroup>

      <Modal open={cancelling !== null} onClose={() => setCancelling(null)} title="Annuler la commande">
        {cancelling ? (
          <form
            className="space-y-4 p-6"
            action={(form) => void cancel(cancelling, String(form.get("reason") ?? ""))}
          >
            <h2 className="text-lg font-semibold">Annuler n° {cancelling.orderNumber}</h2>
            <p className="text-sm text-charcoal-500">La commande sera annulée et le montant restant remboursé sur le moyen de paiement du client.</p>
            <input name="reason" required minLength={3} maxLength={300} placeholder="Motif (obligatoire)" className="w-full rounded-xl bg-white px-4 py-3 ring-1 ring-espresso-900/10" />
            <Button type="submit" variant="danger" className="w-full">
              Annuler et rembourser
            </Button>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
