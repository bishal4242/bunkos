import Link from "next/link";
import { prisma } from "@/lib/database/prisma";
import { formatEur } from "@/lib/money";
import { Badge, Card, EmptyState } from "@/components/ui/primitives";
import { ActionButton, PageHeader } from "@/components/admin/action-button";
import { approveProduct, resolveReviewNote } from "../actions";

/**
 * Menu import approval queue. Imported products stay invisible to customers until a manager
 * has checked them here. Review notes list exactly what the website did not state.
 */
export default async function MenuApprovalPage() {
  const pending = await prisma.product.findMany({
    where: { status: "PENDING_APPROVAL" },
    orderBy: [{ category: { position: "asc" } }, { position: "asc" }],
    include: { category: true, variants: { orderBy: { position: "asc" } }, options: { include: { values: true }, orderBy: { position: "asc" } } },
  });

  return (
    <div>
      <PageHeader
        title="Validation du menu"
        description="Produits importés depuis buna-cs.fr. Vérifiez prix, compositions et options, renseignez les allergènes (fiche produit), puis publiez. Rien n'est visible des clients avant validation."
      />
      {pending.length === 0 ? (
        <EmptyState title="Aucun produit en attente">Tous les produits importés ont été traités.</EmptyState>
      ) : (
        <div className="space-y-3">
          {pending.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-charcoal-500">{p.category.nameFr}</p>
                  <h2 className="text-lg font-semibold">
                    {p.nameFr} <span className="tabular ml-2 text-base font-normal text-espresso-700">{formatEur(p.basePriceCents)}</span>
                  </h2>
                  {p.descriptionFr ? <p className="mt-1 text-sm text-charcoal-700">{p.descriptionFr}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    {p.variants.map((v) => (
                      <Badge key={v.id}>
                        {v.nameFr} {formatEur(v.priceCents)}
                      </Badge>
                    ))}
                    {p.options.map((o) => (
                      <Badge key={o.id} tone="violet">
                        {o.nameFr}: {o.values.map((v) => `${v.nameFr}${v.priceDeltaCents ? ` +${formatEur(v.priceDeltaCents)}` : ""}`).join(", ")}
                      </Badge>
                    ))}
                    <Badge tone={p.allergensVerified ? "matcha" : "amber"}>{p.allergensVerified ? "Allergènes vérifiés" : "Allergènes à renseigner"}</Badge>
                    <Badge>TVA {(p.vatRateBps / 100).toFixed(1)} %</Badge>
                  </div>
                  {p.reviewNotes.length ? (
                    <ul className="mt-3 space-y-1.5">
                      {p.reviewNotes.map((note) => (
                        <li key={note} className="flex items-center gap-2 text-sm text-[#7a4f0c]">
                          <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                          <span className="flex-1">{note}</span>
                          <ActionButton variant="ghost" size="sm" action={resolveReviewNote.bind(null, p.id, note)} success="Point résolu">
                            Vérifié
                          </ActionButton>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {p.sourceRef ? <p className="mt-2 text-xs text-charcoal-500">Source : {p.sourceRef}</p> : null}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Link href={`/admin/products/${p.id}`} className="inline-flex h-9 items-center rounded-full px-4 text-sm ring-1 ring-espresso-900/10 hover:bg-white">
                    Modifier
                  </Link>
                  <ActionButton
                    size="sm"
                    variant="matcha"
                    action={approveProduct.bind(null, p.id)}
                    confirmText={p.reviewNotes.length ? `Publier « ${p.nameFr} » alors que ${p.reviewNotes.length} point(s) restent à vérifier ?` : undefined}
                    success="Produit publié"
                  >
                    Publier
                  </ActionButton>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
