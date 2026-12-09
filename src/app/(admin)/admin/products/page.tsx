import Link from "next/link";
import { prisma } from "@/lib/database/prisma";
import { formatEur } from "@/lib/money";
import { Badge } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data";
import { ActionButton, PageHeader } from "@/components/admin/action-button";
import { setProductAvailability, setProductStatus } from "../actions";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const [products, categories] = await Promise.all([
    prisma.product.findMany({
      where: category ? { category: { slug: category } } : undefined,
      orderBy: [{ category: { position: "asc" } }, { position: "asc" }],
      include: { category: true, inventory: true },
    }),
    prisma.category.findMany({ orderBy: { position: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Produits" description="Prix, disponibilité, options et allergènes. Les commandes passées gardent leur prix d'origine.">
        <Link href="/admin/products/new" className="inline-flex h-9 items-center rounded-full bg-espresso-900 px-4 text-sm font-medium text-cream-50">
          Nouveau produit
        </Link>
      </PageHeader>
      <nav className="flex flex-wrap gap-1.5">
        <Link href="/admin/products" className={`rounded-full px-3 py-1.5 text-sm ${!category ? "bg-espresso-900 text-cream-50" : "bg-white ring-1 ring-espresso-900/10"}`}>
          Toutes
        </Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/admin/products?category=${c.slug}`} className={`rounded-full px-3 py-1.5 text-sm ${category === c.slug ? "bg-espresso-900 text-cream-50" : "bg-white ring-1 ring-espresso-900/10"}`}>
            {c.nameFr}
          </Link>
        ))}
      </nav>
      <DataTable
        rows={products}
        rowKey={(p) => p.id}
        columns={[
          { key: "name", header: "Produit", cell: (p) => <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.nameFr}</Link> },
          { key: "cat", header: "Catégorie", cell: (p) => <span className="text-charcoal-500">{p.category.nameFr}</span> },
          { key: "price", header: "Prix TTC", cell: (p) => formatEur(p.basePriceCents), align: "right" },
          { key: "status", header: "Statut", cell: (p) => <Badge tone={p.status === "PUBLISHED" ? "matcha" : p.status === "PENDING_APPROVAL" ? "violet" : "neutral"}>{p.status}</Badge> },
          { key: "allergens", header: "Allergènes", cell: (p) => <Badge tone={p.allergensVerified ? "matcha" : "amber"}>{p.allergensVerified ? "Vérifiés" : "À vérifier"}</Badge> },
          { key: "stock", header: "Stock", cell: (p) => (p.inventory?.trackStock ? p.inventory.quantity : "—"), align: "right" },
          {
            key: "avail",
            header: "",
            cell: (p) => (
              <div className="flex justify-end gap-1">
                <ActionButton size="sm" variant={p.isAvailable ? "ghost" : "matcha"} action={setProductAvailability.bind(null, p.id, !p.isAvailable)}>
                  {p.isAvailable ? "Rendre indisponible" : "Rendre disponible"}
                </ActionButton>
                {p.status === "PUBLISHED" ? (
                  <ActionButton size="sm" variant="ghost" action={setProductStatus.bind(null, p.id, "ARCHIVED")} confirmText="Archiver ce produit ?">
                    Archiver
                  </ActionButton>
                ) : null}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
