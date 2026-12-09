"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { saveAllergens } from "@/app/(admin)/admin/actions";

type Presence = "CONTAINS" | "MAY_CONTAIN" | "NONE";

/**
 * Allergen declaration (EU 14). Saving requires ticking an explicit verification statement;
 * until then customers see "being verified — ask the team" instead of any allergen claim.
 */
export function AllergenEditor({ productId, verified, all, current }: { productId: string; verified: boolean; all: { code: string; nameFr: string }[]; current: { code: string; presence: "CONTAINS" | "MAY_CONTAIN" }[] }) {
  const [state, setState] = useState<Record<string, Presence>>(Object.fromEntries(all.map((a) => [a.code, current.find((c) => c.code === a.code)?.presence ?? "NONE"])));
  const [confirmed, setConfirmed] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  return (
    <Card className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Allergènes (règlement UE 1169/2011)</h2>
        <Badge tone={verified ? "matcha" : "amber"}>{verified ? "Vérifiés" : "Non vérifiés — non affichés aux clients"}</Badge>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {all.map((a) => (
          <div key={a.code} className="flex items-center justify-between gap-2 rounded-xl bg-cream-50 px-3 py-2 text-sm">
            <span>{a.nameFr}</span>
            <select
              aria-label={a.nameFr}
              value={state[a.code]}
              onChange={(e) => setState((s) => ({ ...s, [a.code]: e.target.value as Presence }))}
              className="rounded-lg bg-white px-2 py-1 text-xs ring-1 ring-espresso-900/10"
            >
              <option value="NONE">Absent</option>
              <option value="CONTAINS">Contient</option>
              <option value="MAY_CONTAIN">Traces possibles</option>
            </select>
          </div>
        ))}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        Je confirme avoir vérifié ces informations à partir des fiches techniques des ingrédients et recettes actuelles.
      </label>
      <Button
        disabled={!confirmed}
        loading={pending}
        onClick={() =>
          start(async () => {
            const r = await saveAllergens({
              productId,
              verified: true,
              allergens: Object.entries(state)
                .filter(([, v]) => v !== "NONE")
                .map(([code, presence]) => ({ code, presence })),
            });
            toast(r.ok ? "Allergènes vérifiés et publiés" : r.error, r.ok ? "success" : "error");
            router.refresh();
          })
        }
      >
        Enregistrer et marquer comme vérifiés
      </Button>
    </Card>
  );
}
