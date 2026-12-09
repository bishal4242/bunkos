"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { inviteEmployee } from "@/app/(admin)/admin/actions";

const LABEL = { OWNER: "Propriétaire", ADMIN: "Administrateur", EMPLOYEE: "Employé" } as const;

export function InviteEmployee({ allowedRoles }: { allowedRoles: readonly ("OWNER" | "ADMIN" | "EMPLOYEE")[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Inviter un membre
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Inviter">
        <form
          className="space-y-4 p-6"
          action={(form) =>
            start(async () => {
              const r = await inviteEmployee({ email: String(form.get("email")), displayName: String(form.get("displayName")), role: String(form.get("role")) });
              toast(r.ok ? (r.message ?? "Invitation envoyée") : r.error, r.ok ? "success" : "error");
              if (r.ok) {
                setOpen(false);
                router.refresh();
              }
            })
          }
        >
          <h2 className="text-lg font-semibold">Inviter un membre de l&apos;équipe</h2>
          <Field label="Nom affiché" htmlFor="displayName">
            <Input id="displayName" name="displayName" required maxLength={80} />
          </Field>
          <Field label="E-mail professionnel" htmlFor="email">
            <Input id="email" name="email" type="email" required />
          </Field>
          <Field label="Rôle" htmlFor="role">
            <Select id="role" name="role" defaultValue="EMPLOYEE">
              {allowedRoles.map((r) => (
                <option key={r} value={r}>
                  {LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" className="w-full" loading={pending}>
            Envoyer l&apos;invitation
          </Button>
        </form>
      </Modal>
    </>
  );
}
