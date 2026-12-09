import { prisma } from "@/lib/database/prisma";
import { PageHeader } from "@/components/admin/action-button";
import { QrManager } from "@/components/admin/qr-manager";

export default async function QrCodesPage() {
  const tables = await prisma.coffeeTable.findMany({
    where: { status: "ACTIVE" },
    orderBy: { number: "asc" },
    include: { qrTokens: { where: { revokedAt: null }, select: { tokenHint: true, createdAt: true } } },
  });
  return (
    <div className="space-y-6">
      <PageHeader
        title="QR codes des tables"
        description="Chaque génération révoque l'ancien code de la table. Le code n'est affiché qu'une seule fois : téléchargez-le ou imprimez-le immédiatement (seule son empreinte est conservée)."
      />
      <QrManager tables={tables.map((t) => ({ id: t.id, number: t.number, label: t.label, hint: t.qrTokens[0]?.tokenHint ?? null, createdAt: t.qrTokens[0]?.createdAt.toISOString() ?? null }))} />
    </div>
  );
}
