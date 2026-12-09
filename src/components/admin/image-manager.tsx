"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Field, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { deleteProductImage, uploadProductImage } from "@/app/(admin)/admin/actions";

export function ImageManager({ productId, images }: { productId: string; images: { id: string; url: string; alt: string }[] }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  return (
    <Card className="space-y-4 p-6">
      <h2 className="font-semibold">Photos</h2>
      <div className="flex flex-wrap gap-3">
        {images.map((img) => (
          <div key={img.id} className="group relative size-28 overflow-hidden rounded-xl bg-cream-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
            <button
              onClick={() =>
                start(async () => {
                  const r = await deleteProductImage(img.id);
                  toast(r.ok ? "Photo supprimée" : r.error, r.ok ? "success" : "error");
                  router.refresh();
                })
              }
              className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-white/90 opacity-0 transition group-hover:opacity-100"
              aria-label="Supprimer la photo"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
      <form
        action={(form) =>
          start(async () => {
            form.set("productId", productId);
            const r = await uploadProductImage(form);
            toast(r.ok ? "Photo ajoutée" : r.error, r.ok ? "success" : "error");
            router.refresh();
          })
        }
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <Field label="Fichier (JPEG, PNG, WebP, AVIF — 5 Mo max.)" htmlFor="file">
          <Input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required />
        </Field>
        <Field label="Texte alternatif" htmlFor="alt">
          <Input id="alt" name="alt" maxLength={160} placeholder="Ex. : Matcha latte glacé dans un verre" />
        </Field>
        <Button type="submit" loading={pending}>
          Envoyer
        </Button>
        <label className="flex items-start gap-2 text-sm sm:col-span-3">
          <input type="checkbox" name="rights" className="mt-1" required />
          BUNA détient les droits d&apos;utilisation de cette photo (photo maison ou licence écrite).
        </label>
      </form>
    </Card>
  );
}
