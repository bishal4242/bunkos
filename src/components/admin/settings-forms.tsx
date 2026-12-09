"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, Field, Input, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { saveOpeningHours, saveSettings } from "@/app/(admin)/admin/actions";

type Settings = {
  acceptOrders: boolean;
  acceptTakeaway: boolean;
  acceptDineIn: boolean;
  requireNetworkAuth: boolean;
  defaultVatRateBps: number;
  vatVerified: boolean;
  dineInPrepMinutes: number;
  takeawayPrepMinutes: number;
  perItemPrepMinutes: number;
  orderPaymentTtlMin: number;
  tableSessionHours: number;
  networkSessionMin: number;
  retentionDays: number;
};

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export function SettingsForm({ initial }: { initial: Settings }) {
  const [s, setS] = useState<Settings>(() => {
    const { acceptOrders, acceptTakeaway, acceptDineIn, requireNetworkAuth, defaultVatRateBps, vatVerified, dineInPrepMinutes, takeawayPrepMinutes, perItemPrepMinutes, orderPaymentTtlMin, tableSessionHours, networkSessionMin, retentionDays } = initial;
    return { acceptOrders, acceptTakeaway, acceptDineIn, requireNetworkAuth, defaultVatRateBps, vatVerified, dineInPrepMinutes, takeawayPrepMinutes, perItemPrepMinutes, orderPaymentTtlMin, tableSessionHours, networkSessionMin, retentionDays };
  });
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const num = (k: keyof Settings, label: string, hint?: string) => (
    <Field label={label} hint={hint} htmlFor={k}>
      <Input id={k} type="number" value={s[k] as number} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} />
    </Field>
  );
  const flag = (k: keyof Settings, label: string, hint?: string) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1 size-4 accent-[#4f6a26]" checked={s[k] as boolean} onChange={(e) => setS({ ...s, [k]: e.target.checked })} />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-charcoal-500">{hint}</span> : null}
      </span>
    </label>
  );

  return (
    <Card className="space-y-6 p-6">
      <h2 className="font-semibold">Commandes</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {flag("acceptOrders", "Accepter les commandes en ligne", "Interrupteur général (ex. : rupture, fermeture exceptionnelle)")}
        {flag("acceptDineIn", "Commande sur place (QR)")}
        {flag("acceptTakeaway", "Vente à emporter")}
        {flag("requireNetworkAuth", "Exiger le Wi-Fi invités BUNA", "Recommandé. Si aucun adaptateur routeur n'est configuré, la commande est bloquée.")}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {num("dineInPrepMinutes", "Préparation sur place (min)")}
        {num("takeawayPrepMinutes", "Préparation à emporter (min)")}
        {num("perItemPrepMinutes", "Par article supplémentaire (min)")}
        {num("orderPaymentTtlMin", "Délai de paiement (min)", "Au-delà, la commande non payée expire")}
        {num("tableSessionHours", "Durée session table (h)")}
        {num("networkSessionMin", "Durée session Wi-Fi (min)")}
      </div>
      <h2 className="font-semibold">TVA et données</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Taux par défaut (nouveaux produits)" htmlFor="vat">
          <Select id="vat" value={s.defaultVatRateBps} onChange={(e) => setS({ ...s, defaultVatRateBps: Number(e.target.value) })}>
            <option value={550}>5,5 %</option>
            <option value={1000}>10 %</option>
            <option value={2000}>20 %</option>
          </Select>
        </Field>
        {num("retentionDays", "Conservation des notes clients (jours)")}
        <div className="pt-6">{flag("vatVerified", "Taux de TVA validés par l'expert-comptable")}</div>
      </div>
      <Button
        loading={pending}
        onClick={() =>
          start(async () => {
            const r = await saveSettings(s);
            toast(r.ok ? "Paramètres enregistrés" : r.error, r.ok ? "success" : "error");
            router.refresh();
          })
        }
      >
        Enregistrer
      </Button>
    </Card>
  );
}

type Day = { weekday: number; opensAt: string; closesAt: string; closed?: boolean };

export function HoursForm({ initial }: { initial: { shop: Day[]; kitchen: Day[] } }) {
  const build = (scope: "SHOP" | "KITCHEN", list: Day[]) =>
    DAYS.map((_, i) => {
      const d = list.find((x) => x.weekday === i + 1);
      return { scope, weekday: i + 1, opensAt: d?.opensAt ?? "08:00", closesAt: d?.closesAt ?? "19:00", closed: d?.closed ?? !d };
    });
  const [rows, setRows] = useState([...build("SHOP", initial.shop), ...build("KITCHEN", initial.kitchen)]);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const update = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Card className="space-y-4 p-6">
      <h2 className="font-semibold">Horaires (Europe/Paris)</h2>
      <div className="grid gap-6 lg:grid-cols-2">
        {(["SHOP", "KITCHEN"] as const).map((scope) => (
          <div key={scope}>
            <p className="mb-2 text-sm font-medium">{scope === "SHOP" ? "Boutique" : "Cuisine"}</p>
            <div className="space-y-1.5">
              {rows.map((r, i) =>
                r.scope !== scope ? null : (
                  <div key={i} className="grid grid-cols-[90px_1fr_1fr_auto] items-center gap-2 text-sm">
                    <span>{DAYS[r.weekday - 1]}</span>
                    <Input type="time" aria-label="Ouverture" value={r.opensAt} disabled={r.closed} onChange={(e) => update(i, { opensAt: e.target.value })} className="py-1.5" />
                    <Input type="time" aria-label="Fermeture" value={r.closesAt} disabled={r.closed} onChange={(e) => update(i, { closesAt: e.target.value })} className="py-1.5" />
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={r.closed} onChange={(e) => update(i, { closed: e.target.checked })} /> fermé
                    </label>
                  </div>
                ),
              )}
            </div>
          </div>
        ))}
      </div>
      <Button
        loading={pending}
        onClick={() =>
          start(async () => {
            const r = await saveOpeningHours(rows);
            toast(r.ok ? "Horaires enregistrés" : r.error, r.ok ? "success" : "error");
            router.refresh();
          })
        }
      >
        Enregistrer les horaires
      </Button>
    </Card>
  );
}

export function RevokeNetworkButton() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={busy}
      onClick={async () => {
        if (!window.confirm("Déconnecter toutes les sessions Wi-Fi de commande en cours ?")) return;
        setBusy(true);
        const res = await fetch("/api/admin/network/revoke", { method: "POST" }).catch(() => null);
        setBusy(false);
        const data = res?.ok ? await res.json() : null;
        toast(data ? `${data.revoked} session(s) révoquée(s)` : "Échec", data ? "success" : "error");
      }}
    >
      Révoquer toutes les sessions Wi-Fi
    </Button>
  );
}
