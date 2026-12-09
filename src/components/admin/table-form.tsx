"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { saveTable } from "@/app/(admin)/admin/actions";

export function TableForm({ table }: { table?: { id: string; number: number; label: string | null; seats: number } }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <Button size="sm" variant={table ? "ghost" : "primary"} onClick={() => setOpen(true)}>
        {table ? "Modifier" : "Nouvelle table"}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Table">
        <form
          className="space-y-4 p-6"
          action={(form) =>
            start(async () => {
              const r = await saveTable(table?.id ?? null, { number: form.get("number"), label: String(form.get("label") ?? "") || undefined, seats: form.get("seats") });
              toast(r.ok ? "Table enregistrée" : r.error, r.ok ? "success" : "error");
              if (r.ok) {
                setOpen(false);
                router.refresh();
              }
            })
          }
        >
          <h2 className="text-lg font-semibold">{table ? `Table ${table.number}` : "Nouvelle table"}</h2>
          <Field label="Numéro" htmlFor="number">
            <Input id="number" name="number" type="number" min={1} max={999} defaultValue={table?.number} required />
          </Field>
          <Field label="Libellé (facultatif)" htmlFor="label">
            <Input id="label" name="label" maxLength={60} defaultValue={table?.label ?? ""} placeholder="Ex. : Terrasse, Banquette" />
          </Field>
          <Field label="Places" htmlFor="seats">
            <Input id="seats" name="seats" type="number" min={1} max={30} defaultValue={table?.seats ?? 2} required />
          </Field>
          <Button type="submit" className="w-full" loading={pending}>
            Enregistrer
          </Button>
        </form>
      </Modal>
    </>
  );
}
