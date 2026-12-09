"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatEur, parseEuroToCents } from "@/lib/money";
import { saveProduct } from "@/app/(admin)/admin/actions";

type Value = { key: string; nameFr: string; nameEn: string; priceDeltaCents: number; isDefault: boolean; isAvailable: boolean };
type Option = { key: string; nameFr: string; nameEn: string; selection: "SINGLE" | "MULTIPLE"; required: boolean; minSelect: number; maxSelect: number; values: Value[] };
type Variant = { key: string; nameFr: string; nameEn: string; priceCents: number; isDefault: boolean; isAvailable: boolean };

export type EditorProduct = {
  slug: string;
  categoryId: string;
  nameFr: string;
  nameEn: string;
  descriptionFr: string;
  descriptionEn: string;
  ingredientsFr: string;
  ingredientsEn: string;
  basePriceCents: number;
  vatRateBps: number;
  isAvailable: boolean;
  requiresKitchen: boolean;
  featured: boolean;
  popular: boolean;
  position: number;
  prepMinutes: number | null;
  dietaryTags: string[];
  variants: Variant[];
  options: Option[];
};

function Euro({ cents, onChange, label }: { cents: number; onChange: (c: number) => void; label: string }) {
  const [text, setText] = useState((cents / 100).toFixed(2).replace(".", ","));
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const c = parseEuroToCents(e.target.value);
        if (c !== null) onChange(c);
      }}
      className={parseEuroToCents(text) === null ? "ring-ember-500" : ""}
    />
  );
}

const slugify = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function ProductEditor({ id, initial, categories }: { id: string | null; initial: EditorProduct; categories: { id: string; nameFr: string }[] }) {
  const [p, setP] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const set = <K extends keyof EditorProduct>(k: K, v: EditorProduct[K]) => setP((x) => ({ ...x, [k]: v }));

  const save = () =>
    start(async () => {
      const r = await saveProduct(id, {
        ...p,
        descriptionFr: p.descriptionFr || null,
        descriptionEn: p.descriptionEn || null,
        ingredientsFr: p.ingredientsFr || null,
        ingredientsEn: p.ingredientsEn || null,
      });
      if (r.ok) {
        toast("Produit enregistré", "success");
        if (!id && r.id) router.replace(`/admin/products/${r.id}`);
        else router.refresh();
      } else toast(r.error, "error");
    });

  return (
    <div className="space-y-6">
      <Card className="grid gap-4 p-6 md:grid-cols-2">
        <Field label="Nom (FR)" htmlFor="nameFr">
          <Input id="nameFr" value={p.nameFr} onChange={(e) => setP((x) => ({ ...x, nameFr: e.target.value, slug: id ? x.slug : slugify(e.target.value) }))} />
        </Field>
        <Field label="Name (EN)" htmlFor="nameEn">
          <Input id="nameEn" value={p.nameEn} onChange={(e) => set("nameEn", e.target.value)} />
        </Field>
        <Field label="Identifiant (URL)" htmlFor="slug">
          <Input id="slug" value={p.slug} onChange={(e) => set("slug", slugify(e.target.value))} />
        </Field>
        <Field label="Catégorie" htmlFor="cat">
          <Select id="cat" value={p.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameFr}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description (FR)" htmlFor="dFr">
          <Textarea id="dFr" value={p.descriptionFr} onChange={(e) => set("descriptionFr", e.target.value)} />
        </Field>
        <Field label="Description (EN)" htmlFor="dEn">
          <Textarea id="dEn" value={p.descriptionEn} onChange={(e) => set("descriptionEn", e.target.value)} />
        </Field>
        <Field label="Composition (FR)" htmlFor="iFr">
          <Textarea id="iFr" value={p.ingredientsFr} onChange={(e) => set("ingredientsFr", e.target.value)} />
        </Field>
        <Field label="Ingredients (EN)" htmlFor="iEn">
          <Textarea id="iEn" value={p.ingredientsEn} onChange={(e) => set("ingredientsEn", e.target.value)} />
        </Field>
        <Field label="Prix TTC (€)" hint={formatEur(p.basePriceCents)}>
          <Euro cents={p.basePriceCents} onChange={(c) => set("basePriceCents", c)} label="Prix" />
        </Field>
        <Field label="TVA (%)" hint="À confirmer avec l'expert-comptable (10 % restauration sur place, 5,5 % certaines ventes à emporter…)" htmlFor="vat">
          <Select id="vat" value={p.vatRateBps} onChange={(e) => set("vatRateBps", Number(e.target.value))}>
            <option value={550}>5,5 %</option>
            <option value={1000}>10 %</option>
            <option value={2000}>20 %</option>
          </Select>
        </Field>
        <Field label="Position" htmlFor="pos">
          <Input id="pos" type="number" min={0} value={p.position} onChange={(e) => set("position", Number(e.target.value))} />
        </Field>
        <Field label="Temps de préparation (min)" htmlFor="prep">
          <Input id="prep" type="number" min={0} value={p.prepMinutes ?? ""} onChange={(e) => set("prepMinutes", e.target.value === "" ? null : Number(e.target.value))} />
        </Field>
        <Field label="Mentions (séparées par des virgules)" hint="Ex. : végétarien, sans gluten — uniquement si vérifié" htmlFor="tags">
          <Input id="tags" value={p.dietaryTags.join(", ")} onChange={(e) => set("dietaryTags", e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10))} />
        </Field>
        <div className="grid grid-cols-2 gap-2 text-sm">
          {(
            [
              ["isAvailable", "Disponible"],
              ["requiresKitchen", "Nécessite la cuisine"],
              ["featured", "Mis en avant"],
              ["popular", "Populaire"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={p[k]} onChange={(e) => set(k, e.target.checked)} className="size-4 accent-[#4f6a26]" />
              {label}
            </label>
          ))}
        </div>
      </Card>

      <Card className="space-y-3 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Variantes (remplacent le prix de base)</h2>
          <Button size="sm" variant="secondary" onClick={() => set("variants", [...p.variants, { key: `v${p.variants.length + 1}`, nameFr: "", nameEn: "", priceCents: p.basePriceCents, isDefault: p.variants.length === 0, isAvailable: true }])}>
            <Plus className="size-4" /> Variante
          </Button>
        </div>
        {p.variants.map((v, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_1fr_110px_auto_auto] items-center gap-2">
            <Input aria-label="Clé" value={v.key} onChange={(e) => set("variants", p.variants.map((x, j) => (j === i ? { ...x, key: slugify(e.target.value) } : x)))} />
            <Input aria-label="Nom FR" placeholder="Nom FR" value={v.nameFr} onChange={(e) => set("variants", p.variants.map((x, j) => (j === i ? { ...x, nameFr: e.target.value } : x)))} />
            <Input aria-label="Nom EN" placeholder="Name EN" value={v.nameEn} onChange={(e) => set("variants", p.variants.map((x, j) => (j === i ? { ...x, nameEn: e.target.value } : x)))} />
            <Euro cents={v.priceCents} label="Prix variante" onChange={(c) => set("variants", p.variants.map((x, j) => (j === i ? { ...x, priceCents: c } : x)))} />
            <label className="flex items-center gap-1 text-xs">
              <input type="radio" name="defaultVariant" checked={v.isDefault} onChange={() => set("variants", p.variants.map((x, j) => ({ ...x, isDefault: j === i })))} /> défaut
            </label>
            <button onClick={() => set("variants", p.variants.filter((_, j) => j !== i))} aria-label="Supprimer" className="text-charcoal-500 hover:text-ember-500">
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Options et suppléments</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => set("options", [...p.options, { key: `option-${p.options.length + 1}`, nameFr: "", nameEn: "", selection: "SINGLE", required: false, minSelect: 0, maxSelect: 1, values: [{ key: "valeur", nameFr: "", nameEn: "", priceDeltaCents: 0, isDefault: false, isAvailable: true }] }])}
          >
            <Plus className="size-4" /> Groupe d&apos;options
          </Button>
        </div>
        {p.options.map((o, i) => {
          const update = (patch: Partial<Option>) => set("options", p.options.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <div key={i} className="space-y-2 rounded-xl bg-cream-50 p-4 ring-1 ring-espresso-900/[0.06]">
              <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
                <Input aria-label="Clé" value={o.key} onChange={(e) => update({ key: slugify(e.target.value) })} />
                <Input placeholder="Nom FR" aria-label="Nom FR" value={o.nameFr} onChange={(e) => update({ nameFr: e.target.value })} />
                <Input placeholder="Name EN" aria-label="Nom EN" value={o.nameEn} onChange={(e) => update({ nameEn: e.target.value })} />
                <button onClick={() => set("options", p.options.filter((_, j) => j !== i))} aria-label="Supprimer le groupe" className="text-charcoal-500 hover:text-ember-500">
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <Select aria-label="Sélection" className="w-auto py-2" value={o.selection} onChange={(e) => update({ selection: e.target.value as Option["selection"], maxSelect: e.target.value === "SINGLE" ? 1 : Math.max(2, o.maxSelect) })}>
                  <option value="SINGLE">Choix unique</option>
                  <option value="MULTIPLE">Choix multiple</option>
                </Select>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={o.required} onChange={(e) => update({ required: e.target.checked, minSelect: e.target.checked ? 1 : 0 })} /> Obligatoire
                </label>
                {o.selection === "MULTIPLE" ? (
                  <label className="flex items-center gap-1.5">
                    Max <Input type="number" min={1} max={10} className="w-20 py-2" value={o.maxSelect} onChange={(e) => update({ maxSelect: Number(e.target.value) })} />
                  </label>
                ) : null}
              </div>
              {o.values.map((v, k) => {
                const updateValue = (patch: Partial<Value>) => update({ values: o.values.map((x, m) => (m === k ? { ...x, ...patch } : x)) });
                return (
                  <div key={k} className="grid grid-cols-[1fr_1fr_1fr_110px_auto_auto_auto] items-center gap-2 pl-4">
                    <Input aria-label="Clé valeur" value={v.key} onChange={(e) => updateValue({ key: slugify(e.target.value) })} />
                    <Input placeholder="Nom FR" aria-label="Nom FR valeur" value={v.nameFr} onChange={(e) => updateValue({ nameFr: e.target.value })} />
                    <Input placeholder="Name EN" aria-label="Nom EN valeur" value={v.nameEn} onChange={(e) => updateValue({ nameEn: e.target.value })} />
                    <Euro cents={v.priceDeltaCents} label="Supplément" onChange={(c) => updateValue({ priceDeltaCents: c })} />
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={v.isDefault} onChange={(e) => updateValue({ isDefault: e.target.checked })} /> défaut
                    </label>
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" checked={v.isAvailable} onChange={(e) => updateValue({ isAvailable: e.target.checked })} /> dispo
                    </label>
                    <button onClick={() => update({ values: o.values.filter((_, m) => m !== k) })} aria-label="Supprimer la valeur" className="text-charcoal-500 hover:text-ember-500">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })}
              <Button size="sm" variant="ghost" onClick={() => update({ values: [...o.values, { key: `valeur-${o.values.length + 1}`, nameFr: "", nameEn: "", priceDeltaCents: 0, isDefault: false, isAvailable: true }] })}>
                <Plus className="size-4" /> Valeur
              </Button>
            </div>
          );
        })}
      </Card>

      <div className="sticky bottom-4 flex justify-end">
        <Button size="lg" loading={pending} onClick={save} className="shadow-lift">
          Enregistrer le produit
        </Button>
      </div>
    </div>
  );
}
