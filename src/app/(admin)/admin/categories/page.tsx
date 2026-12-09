import { prisma } from "@/lib/database/prisma";
import { Badge } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data";
import { ActionButton, PageHeader } from "@/components/admin/action-button";
import { CategoryForm } from "@/components/admin/category-form";
import { setCategoryStatus } from "../actions";

export default async function CategoriesPage() {
  const categories = await prisma.category.findMany({ orderBy: { position: "asc" }, include: { _count: { select: { products: true } } } });
  return (
    <div className="space-y-6">
      <PageHeader title="Catégories" description="Ordre d'affichage, noms FR/EN et publication.">
        <CategoryForm />
      </PageHeader>
      <DataTable
        rows={categories}
        rowKey={(c) => c.id}
        columns={[
          { key: "pos", header: "#", cell: (c) => c.position },
          { key: "name", header: "Nom", cell: (c) => <span className="font-medium">{c.nameFr}</span> },
          { key: "en", header: "English", cell: (c) => c.nameEn },
          { key: "count", header: "Produits", cell: (c) => c._count.products, align: "right" },
          { key: "status", header: "Statut", cell: (c) => <Badge tone={c.status === "PUBLISHED" ? "matcha" : c.status === "ARCHIVED" ? "neutral" : "amber"}>{c.status}</Badge> },
          {
            key: "actions",
            header: "",
            cell: (c) => (
              <div className="flex justify-end gap-1">
                <CategoryForm category={c} />
                {c.status !== "PUBLISHED" ? (
                  <ActionButton size="sm" variant="secondary" action={setCategoryStatus.bind(null, c.id, "PUBLISHED")}>
                    Publier
                  </ActionButton>
                ) : (
                  <ActionButton size="sm" variant="ghost" action={setCategoryStatus.bind(null, c.id, "ARCHIVED")} confirmText="Archiver cette catégorie ? Ses produits ne seront plus visibles.">
                    Archiver
                  </ActionButton>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
