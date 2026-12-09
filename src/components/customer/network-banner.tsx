"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useI18n } from "@/i18n/client";

/** Tells customers up-front when they cannot order (not on guest Wi-Fi / ordering not enabled). */
export function NetworkBanner() {
  const { t } = useI18n();
  const [state, setState] = useState<"ok" | "required" | "unavailable">("ok");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/network", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { required: boolean; providerConfigured: boolean; authorized: boolean } | null) => {
        if (cancelled || !s || s.authorized) return;
        setState(s.providerConfigured ? "required" : "unavailable");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "ok") return null;
  return (
    <div className="border-b border-amber-500/20 bg-amber-500/10 no-print" role="status">
      <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 text-sm text-[#7a4f0c] sm:px-6">
        <WifiOff className="size-4 shrink-0" aria-hidden />
        {state === "required" ? t("network.required") : t("network.unavailable")}
      </p>
    </div>
  );
}
