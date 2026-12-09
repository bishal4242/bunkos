"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, Field, Input } from "@/components/ui/primitives";
import { supabaseBrowser } from "@/lib/auth/supabase-browser";

/**
 * Staff sign-in with Supabase Auth (passwords hashed and stored by Supabase, never by BUNA OS).
 * Supabase applies its own brute-force rate limits on the auth endpoints.
 */
export function LoginForm({ initialError }: { initialError: string | null }) {
  const router = useRouter();
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);

  async function submit(form: FormData) {
    setLoading(true);
    setError(null);
    const { error: authError } = await supabaseBrowser().auth.signInWithPassword({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    setLoading(false);
    if (authError) {
      setError("Identifiants incorrects.");
      return;
    }
    router.replace("/staff/mfa");
    router.refresh();
  }

  return (
    <Card className="p-6">
      <h1 className="mb-1 text-lg font-semibold">Connexion équipe</h1>
      <p className="mb-6 text-sm text-charcoal-500">Cuisine et administration</p>
      <form action={submit} className="space-y-4">
        <Field label="E-mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="Mot de passe" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} />
        </Field>
        {error ? (
          <p className="text-sm text-ember-500" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={loading}>
          Se connecter
        </Button>
      </form>
    </Card>
  );
}
