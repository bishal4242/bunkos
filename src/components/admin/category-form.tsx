"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { saveCategory } from "@/app/(admin)/admin/actions";

type Category = { id: string; slug: string; nameFr: string; nameEn: string; descriptionFr: string | null; descriptionEn: string | null; position: number };

export function CategoryForm({ category }: { category?: Category }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  return (
    <>
      <Button size="sm" variant={category ? "ghost" : "primary"} onClick={() => setOpen(true)}>
        {category ? "Modifier" : "Nouvelle catégorie"}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Catégorie">
        <form
          className="space-y-4 p-6"
          action={(form) =>
            start(async () => {
              const r = await saveCategory(category?.id ?? null, {
                slug: String(form.get("slug")),
                nameFr: String(form.get("nameFr")),
                nameEn: String(form.get("nameEn")),
                descriptionFr: String(form.get("descriptionFr") ?? "") || undefined,
                descriptionEn: String(form.get("descriptionEn") ?? "") || undefined,
                position: Number(form.get("position")),
              });
              toast(r.ok ? "Catégorie enregistrée" : r.error, r.ok ? "success" : "error");
              if (r.ok) {
                setOpen(false);
                router.refresh();
              }
            })
          }
        >
          <h2 className="text-lg font-semibold">{category ? "Modifier la catégorie" : "Nouvelle catégorie"}</h2>
          <Field label="Identifiant (URL)" hint="minuscules, chiffres et tirets" htmlFor="slug">
            <Input id="slug" name="slug" defaultValue={category?.slug} pattern="[a-z0-9-]+" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nom (FR)" htmlFor="nameFr">
              <Input id="nameFr" name="nameFr" defaultValue={category?.nameFr} required />
            </Field>
            <Field label="Name (EN)" htmlFor="nameEn">
              <Input id="nameEn" name="nameEn" defaultValue={category?.nameEn} required />
            </Field>
          </div>
          <Field label="Description (FR)" htmlFor="descriptionFr">
            <Input id="descriptionFr" name="descriptionFr" defaultValue={category?.descriptionFr ?? ""} />
          </Field>
          <Field label="Description (EN)" htmlFor="descriptionEn">
            <Input id="descriptionEn" name="descriptionEn" defaultValue={category?.descriptionEn ?? ""} />
          </Field>
          <Field label="Position" htmlFor="position">
            <Input id="position" name="position" type="number" min={0} defaultValue={category?.position ?? 0} />
          </Field>
          <Button type="submit" className="w-full" loading={pending}>
            Enregistrer
          </Button>
        </form>
      </Modal>
    </>
  );
}
