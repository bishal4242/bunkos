"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { updateInventory } from "@/app/(admin)/admin/actions";

type Row = { productId: string; name: string; category: string; isAvailable: boolean; trackStock: boolean; quantity: number; lowStockThreshold: number };

function InventoryRow({ row }: { row: Row }) {
  const [r, setR] = useState(row);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const dirty = r.trackStock !== row.trackStock || r.quantity !== row.quantity || r.lowStockThreshold !== row.lowStockThreshold;
  const low = r.trackStock && r.quantity <= r.lowStockThreshold;
  return (
    <tr className="border-b hairline last:border-0">
      <td className="px-4 py-2.5">
        <p className="font-medium">{r.name}</p>
        <p className="text-xs text-charcoal-500">{r.category}</p>
      </td>
      <td className="px-4">
        <input type="checkbox" aria-label="Suivre le stock" checked={r.trackStock} onChange={(e) => setR({ ...r, trackStock: e.target.checked })} />
      </td>
      <td className="px-4">
        <input type="number" aria-label="Quantité" disabled={!r.trackStock} className="w-24 rounded-lg bg-white px-2 py-1.5 text-right ring-1 ring-espresso-900/10 disabled:opacity-40" value={r.quantity} onChange={(e) => setR({ ...r, quantity: Number(e.target.value) })} />
      </td>
      <td className="px-4">
        <input type="number" aria-label="Seuil d'alerte" disabled={!r.trackStock} className="w-20 rounded-lg bg-white px-2 py-1.5 text-right ring-1 ring-espresso-900/10 disabled:opacity-40" value={r.lowStockThreshold} onChange={(e) => setR({ ...r, lowStockThreshold: Number(e.target.value) })} />
      </td>
      <td className="px-4">{!row.isAvailable ? <Badge tone="ember">Indisponible</Badge> : low ? <Badge tone="amber">Stock bas</Badge> : <Badge tone="matcha">OK</Badge>}</td>
      <td className="px-4 text-right">
        <Button
          size="sm"
          variant={dirty ? "primary" : "ghost"}
          disabled={!dirty}
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await updateInventory({ productId: r.productId, trackStock: r.trackStock, quantity: r.quantity, lowStockThreshold: r.lowStockThreshold });
              toast(res.ok ? "Stock mis à jour" : res.error, res.ok ? "success" : "error");
              router.refresh();
            })
          }
        >
          Enregistrer
        </Button>
      </td>
    </tr>
  );
}

export function InventoryTable({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-espresso-900/[0.06]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b hairline text-left text-xs uppercase tracking-wider text-charcoal-500">
            <th className="px-4 py-3 font-medium">Produit</th>
            <th className="px-4 py-3 font-medium">Suivi</th>
            <th className="px-4 py-3 font-medium">Quantité</th>
            <th className="px-4 py-3 font-medium">Alerte</th>
            <th className="px-4 py-3 font-medium">État</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <InventoryRow key={r.productId} row={r} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
