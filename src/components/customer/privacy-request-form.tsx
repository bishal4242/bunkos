"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/client";

export function PrivacyRequestForm() {
  const { locale } = useI18n();
  const fr = locale === "fr";
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function submit(form: FormData) {
    setState("sending");
    const res = await fetch("/api/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: form.get("type"), contactEmail: form.get("email"), details: String(form.get("details") ?? "") || undefined }),
    }).catch(() => null);
    setState(res?.ok ? "sent" : "error");
  }

  if (state === "sent") return <Card className="p-5 text-sm">{fr ? "Demande enregistrée. Nous vous répondrons sous 30 jours." : "Request received. We will reply within 30 days."}</Card>;
  return (
    <Card className="p-5">
      <form action={submit} className="space-y-4">
        <Field label={fr ? "Type de demande" : "Request type"} htmlFor="type">
          <Select id="type" name="type" defaultValue="ACCESS">
            <option value="ACCESS">{fr ? "Accès à mes données" : "Access my data"}</option>
            <option value="DELETION">{fr ? "Effacement de mes données" : "Erase my data"}</option>
          </Select>
        </Field>
        <Field label="E-mail" htmlFor="email">
          <Input id="email" name="email" type="email" required maxLength={200} />
        </Field>
        <Field label={fr ? "Précisions (n° de commande, date…)" : "Details (order number, date…)"} htmlFor="details">
          <Textarea id="details" name="details" maxLength={2000} />
        </Field>
        {state === "error" ? <p className="text-sm text-ember-500">{fr ? "Envoi impossible. Écrivez à contact@buna-cs.fr." : "Could not send. Email contact@buna-cs.fr."}</p> : null}
        <Button type="submit" loading={state === "sending"}>
          {fr ? "Envoyer" : "Send"}
        </Button>
      </form>
    </Card>
  );
}
