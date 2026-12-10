"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Field, Input, Skeleton } from "@/components/ui/primitives";
import { supabaseBrowser } from "@/lib/auth/supabase-browser";

/**
 * TOTP multi-factor authentication via Supabase Auth MFA.
 * First visit: enrol an authenticator app (QR code). Afterwards: enter the 6-digit code.
 * A successful verify upgrades the session to AAL2, which the server checks on every request.
 */
export function MfaGate() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrolQr, setEnrolQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = supabaseBrowser();
      const { data } = await supabase.auth.mfa.listFactors();
      const verified = data?.totp.find((f: { id: string; status: string }) => f.status === "verified");
      if (verified) {
        setFactorId(verified.id);
      } else {
        const { data: enrolled, error: enrolError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `BUNA OS ${new Date().toISOString().slice(0, 10)}` });
        if (enrolError || !enrolled) setError("Impossible de démarrer l'enrôlement MFA.");
        else {
          setFactorId(enrolled.id);
          setEnrolQr(enrolled.totp.qr_code);
          setSecret(enrolled.totp.secret);
        }
      }
      setReady(true);
    })();
  }, []);

  async function verify(form: FormData) {
    if (!factorId) return;
    setLoading(true);
    setError(null);
    const code = String(form.get("code") ?? "").replace(/\s/g, "");
    const { error: verifyError } = await supabaseBrowser().auth.mfa.challengeAndVerify({ factorId, code });
    setLoading(false);
    if (verifyError) {
      setError("Code invalide ou expiré.");
      return;
    }
    router.refresh();
  }

  if (!ready) return <Skeleton className="h-72" />;
  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <ShieldCheck className="size-5 text-matcha-700" />
        <h1 className="text-lg font-semibold">Double authentification</h1>
      </div>
      {enrolQr ? (
        <div className="mb-5 space-y-3 text-sm text-charcoal-700">
          <p>Scannez ce QR code avec une application d&apos;authentification (Google Authenticator, 1Password, Authy…).</p>
          {/* Supabase returns the QR as an SVG data URL generated server-side. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enrolQr} alt="QR code d'enrôlement MFA" className="mx-auto size-44 rounded-xl bg-white p-2" />
          {secret ? <p className="break-all rounded-lg bg-cream-200 p-2 text-center font-mono text-xs">{secret}</p> : null}
        </div>
      ) : (
        <p className="mb-5 text-sm text-charcoal-500">Saisissez le code à 6 chiffres de votre application.</p>
      )}
      <form action={verify} className="space-y-4">
        <Field label="Code" htmlFor="code">
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required className="text-center text-xl tracking-[0.4em]" />
        </Field>
        {error ? (
          <p className="text-sm text-ember-500" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" loading={loading}>
          Vérifier
        </Button>
      </form>
    </Card>
  );
}
