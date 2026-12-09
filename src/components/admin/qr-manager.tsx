"use client";

import { useState } from "react";
import { Download, Printer, RefreshCw, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

type Row = { id: string; number: number; label: string | null; hint: string | null; createdAt: string | null };
type Generated = { tableNumber: number; svg: string; png: string; hint: string };

export function QrManager({ tables }: { tables: Row[] }) {
  const toast = useToast();
  const [generated, setGenerated] = useState<Record<string, Generated>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function generate(row: Row) {
    if (row.hint && !window.confirm(`Régénérer le QR de la table ${row.number} ? L'ancien code imprimé cessera de fonctionner.`)) return;
    setBusy(row.id);
    const res = await fetch(`/api/admin/tables/${row.id}/qr`, { method: "POST" }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return toast("Génération impossible", "error");
    const data = (await res.json()) as Generated;
    setGenerated((g) => ({ ...g, [row.id]: data }));
    toast(`QR de la table ${row.number} généré`, "success");
  }

  async function revoke(row: Row) {
    if (!window.confirm(`Révoquer le QR de la table ${row.number} ?`)) return;
    const res = await fetch(`/api/admin/tables/${row.id}/qr`, { method: "DELETE" }).catch(() => null);
    toast(res?.ok ? "QR révoqué" : "Révocation impossible", res?.ok ? "success" : "error");
  }

  function print(g: Generated) {
    const w = window.open("", "_blank", "width=600,height=800");
    if (!w) return;
    // Printable card. The SVG comes from our own API (qrcode library output), not user input.
    w.document.write(`<!doctype html><title>Table ${g.tableNumber}</title><style>body{font-family:Georgia,serif;text-align:center;padding:40px;color:#241811}h1{font-size:56px;margin:0}p{font:14px system-ui;color:#5c5753}svg{width:320px;height:320px}</style><p>BUNA · Coffee shop</p><h1>Table ${g.tableNumber}</h1>${g.svg}<p>Scannez pour commander · Scan to order</p><p>Connectez-vous d'abord au Wi-Fi invités BUNA</p>`);
    w.document.close();
    // Printing is triggered from here: inline scripts are blocked by our Content-Security-Policy.
    w.focus();
    w.print();
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {tables.map((t) => {
        const g = generated[t.id];
        return (
          <Card key={t.id} className="flex flex-col p-5">
            <div className="flex items-baseline justify-between">
              <p className="display text-3xl">Table {t.number}</p>
              <span className="text-xs text-charcoal-500">{t.label}</span>
            </div>
            <p className="mt-1 text-xs text-charcoal-500">{t.hint ? `Code actif ${t.hint}… depuis le ${new Date(t.createdAt!).toLocaleDateString("fr-FR")}` : "Aucun QR actif"}</p>
            {g ? (
              <div className="my-4 rounded-xl bg-white p-3 ring-1 ring-espresso-900/10 [&_svg]:mx-auto [&_svg]:size-48" dangerouslySetInnerHTML={{ __html: g.svg }} />
            ) : (
              <div className="my-4 grid h-[216px] place-items-center rounded-xl bg-cream-200/60 text-center text-xs text-charcoal-500">Le QR n&apos;est visible qu&apos;au moment de sa génération</div>
            )}
            <div className="mt-auto flex flex-wrap gap-2">
              <Button size="sm" loading={busy === t.id} onClick={() => void generate(t)}>
                <RefreshCw className="size-4" /> {t.hint || g ? "Régénérer" : "Générer"}
              </Button>
              {g ? (
                <>
                  <a href={g.png} download={`buna-table-${t.number}.png`} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm ring-1 ring-espresso-900/10 hover:bg-white">
                    <Download className="size-4" /> PNG
                  </a>
                  <a href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(g.svg)}`} download={`buna-table-${t.number}.svg`} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm ring-1 ring-espresso-900/10 hover:bg-white">
                    <Download className="size-4" /> SVG
                  </a>
                  <Button size="sm" variant="ghost" onClick={() => print(g)}>
                    <Printer className="size-4" /> Imprimer
                  </Button>
                </>
              ) : null}
              {t.hint ? (
                <Button size="sm" variant="ghost" onClick={() => void revoke(t)}>
                  <ShieldOff className="size-4" /> Révoquer
                </Button>
              ) : null}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
