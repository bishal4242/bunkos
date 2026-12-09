import { prisma } from "@/lib/database/prisma";
import { PageHeader } from "@/components/admin/action-button";
import { InventoryTable } from "@/components/admin/inventory-table";

export default async function InventoryPage() {
  const products = await prisma.product.findMany({
    where: { status: { not: "ARCHIVED" } },
    orderBy: [{ category: { position: "asc" } }, { position: "asc" }],
    include: { inventory: true, category: { select: { nameFr: true } } },
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Stock" description="Activez le suivi pour les produits comptés (pâtisseries…). Le stock est décrémenté au paiement ; à zéro, le produit devient indisponible automatiquement." />
      <InventoryTable
        rows={products.map((p) => ({
          productId: p.id,
          name: p.nameFr,
          category: p.category.nameFr,
          isAvailable: p.isAvailable,
          trackStock: p.inventory?.trackStock ?? false,
          quantity: p.inventory?.quantity ?? 0,
          lowStockThreshold: p.inventory?.lowStockThreshold ?? 5,
        }))}
      />
    </div>
  );
}
