import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import type { MenuCategory, MenuProduct } from "@/features/menu/types";

const productInclude = {
  category: { select: { slug: true } },
  variants: { orderBy: { position: "asc" } },
  options: { orderBy: { position: "asc" }, include: { values: { orderBy: { position: "asc" } } } },
  allergens: { include: { allergen: true } },
  images: { where: { rightsConfirmed: true }, orderBy: { position: "asc" }, take: 1 },
  inventory: true,
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function toMenuProduct(p: ProductRow): MenuProduct {
  const image = p.images[0];
  return {
    id: p.id,
    slug: p.slug,
    categorySlug: p.category.slug,
    nameFr: p.nameFr,
    nameEn: p.nameEn,
    descriptionFr: p.descriptionFr,
    descriptionEn: p.descriptionEn,
    basePriceCents: p.basePriceCents,
    vatRateBps: p.vatRateBps,
    status: p.status,
    isAvailable: p.isAvailable,
    requiresKitchen: p.requiresKitchen,
    allergensVerified: p.allergensVerified,
    // Unverified allergen data is never presented as fact.
    allergens: p.allergensVerified
      ? p.allergens.map((a) => ({ code: a.allergen.code, nameFr: a.allergen.nameFr, nameEn: a.allergen.nameEn, presence: a.presence }))
      : [],
    variants: p.variants.map((v) => ({ key: v.key, nameFr: v.nameFr, nameEn: v.nameEn, priceCents: v.priceCents, isDefault: v.isDefault, isAvailable: v.isAvailable })),
    options: p.options.map((o) => ({
      key: o.key,
      nameFr: o.nameFr,
      nameEn: o.nameEn,
      selection: o.selection,
      required: o.required,
      minSelect: o.minSelect,
      maxSelect: o.maxSelect,
      values: o.values.map((v) => ({
        key: v.key,
        nameFr: v.nameFr,
        nameEn: v.nameEn,
        priceDeltaCents: v.priceDeltaCents,
        isDefault: v.isDefault,
        isAvailable: v.isAvailable,
      })),
    })),
    imageUrl: image?.url ?? null,
    imageAlt: image?.altFr ?? null,
    featured: p.featured,
    popular: p.popular,
    dietaryTags: p.dietaryTags,
    outOfStock: Boolean(p.inventory?.trackStock && p.inventory.quantity <= 0),
  };
}

/** Customer menu: only PUBLISHED categories and PUBLISHED products. */
export async function loadPublishedMenu(): Promise<MenuCategory[]> {
  const categories = await prisma.category.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { position: "asc" },
    include: { products: { where: { status: "PUBLISHED" }, orderBy: { position: "asc" }, include: productInclude } },
  });
  return categories
    .map((c) => ({ slug: c.slug, nameFr: c.nameFr, nameEn: c.nameEn, products: c.products.map(toMenuProduct) }))
    .filter((c) => c.products.length > 0);
}

export async function loadPublishedProduct(slug: string): Promise<MenuProduct | null> {
  const p = await prisma.product.findFirst({
    where: { slug, status: "PUBLISHED", category: { status: "PUBLISHED" } },
    include: productInclude,
  });
  return p ? toMenuProduct(p) : null;
}

/** For server-side pricing. Status is checked by priceLine, so unpublished products are rejected there. */
export async function loadProductsForPricing(slugs: string[]): Promise<Map<string, MenuProduct>> {
  const rows = await prisma.product.findMany({
    where: { slug: { in: [...new Set(slugs)] }, category: { status: "PUBLISHED" } },
    include: productInclude,
  });
  return new Map(rows.map((r) => [r.slug, toMenuProduct(r)]));
}
