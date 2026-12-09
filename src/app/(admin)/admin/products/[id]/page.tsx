import { notFound } from "next/navigation";
import { prisma } from "@/lib/database/prisma";
import { uuidSchema } from "@/lib/validation/schemas";
import { PageHeader } from "@/components/admin/action-button";
import { ProductEditor, type EditorProduct } from "@/components/admin/product-editor";
import { AllergenEditor } from "@/components/admin/allergen-editor";
import { ImageManager } from "@/components/admin/image-manager";

/** /admin/products/new creates a product; /admin/products/:id edits one. */
export default async function ProductEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !uuidSchema.safeParse(id).success) notFound();

  const [categories, allergens, settings, product] = await Promise.all([
    prisma.category.findMany({ orderBy: { position: "asc" }, select: { id: true, nameFr: true } }),
    prisma.allergen.findMany({ orderBy: { code: "asc" } }),
    prisma.businessSettings.findUnique({ where: { id: 1 } }),
    isNew
      ? null
      : prisma.product.findUnique({
          where: { id },
          include: { variants: { orderBy: { position: "asc" } }, options: { orderBy: { position: "asc" }, include: { values: { orderBy: { position: "asc" } } } }, allergens: { include: { allergen: true } }, images: { orderBy: { position: "asc" } } },
        }),
  ]);
  if (!isNew && !product) notFound();

  const initial: EditorProduct = product
    ? {
        slug: product.slug,
        categoryId: product.categoryId,
        nameFr: product.nameFr,
        nameEn: product.nameEn,
        descriptionFr: product.descriptionFr ?? "",
        descriptionEn: product.descriptionEn ?? "",
        ingredientsFr: product.ingredientsFr ?? "",
        ingredientsEn: product.ingredientsEn ?? "",
        basePriceCents: product.basePriceCents,
        vatRateBps: product.vatRateBps,
        isAvailable: product.isAvailable,
        requiresKitchen: product.requiresKitchen,
        featured: product.featured,
        popular: product.popular,
        position: product.position,
        prepMinutes: product.prepMinutes,
        dietaryTags: product.dietaryTags,
        variants: product.variants.map(({ key, nameFr, nameEn, priceCents, isDefault, isAvailable }) => ({ key, nameFr, nameEn, priceCents, isDefault, isAvailable })),
        options: product.options.map((o) => ({
          key: o.key,
          nameFr: o.nameFr,
          nameEn: o.nameEn,
          selection: o.selection,
          required: o.required,
          minSelect: o.minSelect,
          maxSelect: o.maxSelect,
          values: o.values.map(({ key, nameFr, nameEn, priceDeltaCents, isDefault, isAvailable }) => ({ key, nameFr, nameEn, priceDeltaCents, isDefault, isAvailable })),
        })),
      }
    : {
        slug: "",
        categoryId: categories[0]?.id ?? "",
        nameFr: "",
        nameEn: "",
        descriptionFr: "",
        descriptionEn: "",
        ingredientsFr: "",
        ingredientsEn: "",
        basePriceCents: 0,
        vatRateBps: settings?.defaultVatRateBps ?? 1000,
        isAvailable: true,
        requiresKitchen: false,
        featured: false,
        popular: false,
        position: 0,
        prepMinutes: null,
        dietaryTags: [],
        variants: [],
        options: [],
      };

  return (
    <div className="space-y-8">
      <PageHeader title={isNew ? "Nouveau produit" : product!.nameFr} description={product?.status ? `Statut : ${product.status}` : "Le produit sera créé en brouillon."} />
      <ProductEditor id={isNew ? null : id} initial={initial} categories={categories} />
      {product ? (
        <>
          <AllergenEditor
            productId={product.id}
            verified={product.allergensVerified}
            all={allergens.map((a) => ({ code: a.code, nameFr: a.nameFr }))}
            current={product.allergens.map((a) => ({ code: a.allergen.code, presence: a.presence }))}
          />
          <ImageManager productId={product.id} images={product.images.map((i) => ({ id: i.id, url: i.url, alt: i.altFr }))} />
        </>
      ) : null}
    </div>
  );
}
