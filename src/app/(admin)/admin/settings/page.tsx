import { prisma } from "@/lib/database/prisma";
import { requireStaffPage } from "@/lib/auth/session";
import { formatParisDateTime } from "@/lib/time";
import { Badge, Card } from "@/components/ui/primitives";
import { ActionButton, PageHeader } from "@/components/admin/action-button";
import { SettingsForm, HoursForm, RevokeNetworkButton } from "@/components/admin/settings-forms";
import { currentNetworkProvider } from "@/services/network-service";
import { getHours, getSettings } from "@/services/settings-service";
import { resolvePrivacyRequest } from "../actions";

export default async function SettingsPage() {
  await requireStaffPage("settings:manage");
  const [settings, hours, privacy] = await Promise.all([getSettings(), getHours(), prisma.privacyRequest.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" } })]);
  const provider = currentNetworkProvider();

  return (
    <div className="space-y-8">
      <PageHeader title="Paramètres" description="Réservé au propriétaire. Chaque modification est journalisée." />
      <SettingsForm initial={settings} />
      <HoursForm initial={hours} />

      <Card className="space-y-3 p-6">
        <h2 className="font-semibold">Wi-Fi invités</h2>
        <p className="text-sm text-charcoal-700">
          Adaptateur : <code>{provider.id}</code> <Badge tone={provider.isConfigured() ? "matcha" : "amber"}>{provider.isConfigured() ? "configuré" : "non configuré — commande bloquée si exigée"}</Badge>
        </p>
        <p className="text-xs text-charcoal-500">Le modèle de routeur n&apos;est pas encore identifié. Voir docs/router-integration.md pour les prérequis matériels.</p>
        <RevokeNetworkButton />
      </Card>

      <Card className="p-6">
        <h2 className="mb-3 font-semibold">Demandes RGPD ouvertes</h2>
        {privacy.length === 0 ? (
          <p className="text-sm text-charcoal-500">Aucune demande en attente.</p>
        ) : (
          <ul className="divide-y divide-espresso-900/[0.06] text-sm">
            {privacy.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">
                    {r.type === "ACCESS" ? "Accès" : "Effacement"} · {r.contactEmail}
                  </p>
                  <p className="text-xs text-charcoal-500">
                    {formatParisDateTime(r.createdAt)} — réponse due sous 30 jours. {r.details}
                  </p>
                </div>
                <div className="flex gap-1">
                  <ActionButton size="sm" variant="matcha" action={resolvePrivacyRequest.bind(null, r.id, "COMPLETED")}>
                    Traitée
                  </ActionButton>
                  <ActionButton size="sm" variant="ghost" action={resolvePrivacyRequest.bind(null, r.id, "REJECTED")}>
                    Rejetée
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
