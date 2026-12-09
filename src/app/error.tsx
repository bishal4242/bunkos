"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="display text-4xl text-espresso-900">Un instant…</h1>
        <p className="mt-3 text-charcoal-500">Une erreur est survenue. Vos commandes payées sont enregistrées.</p>
        {error.digest ? <p className="mt-1 text-xs text-charcoal-500">Réf. {error.digest}</p> : null}
        <button onClick={reset} className="mt-6 inline-flex h-11 items-center rounded-full bg-espresso-900 px-5 text-cream-50">
          Réessayer
        </button>
      </div>
    </div>
  );
}
