import type { PrismaClient } from "@prisma/client";
import { BUNA_MENU, GLOBAL_REVIEW_NOTES, MENU_SOURCE } from "../prisma/data/buna-menu";

/**
 * Administrator-assisted menu import. Creates missing categories and products from the
 * verified dataset in prisma/data/buna-menu.ts. Existing products (same slug) are left
 * untouched so edits made in the admin are never overwritten.
 *
 * VAT: the default rate from BusinessSettings (10 %) is applied and flagged for review.
 */
export async function importBunaMenu(prisma: PrismaClient) {
  const settings = await prisma.businessSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  let categoriesCreated = 0;
  let productsCreated = 0;
  let productsSkipped = 0;

  for (const [ci, cat] of BUNA_MENU.entries()) {
    const existingCategory = await prisma.category.findUnique({ where: { slug: cat.slug } });
    const category =
      existingCategory ??
      (await prisma.category.create({
        data: { slug: cat.slug, nameFr: cat.nameFr, nameEn: cat.nameEn, position: ci, status: "PENDING_APPROVAL" },
      }));
    if (!existingCategory) categoriesCreated++;

    for (const [pi, p] of cat.products.entries()) {
      if (await prisma.product.findUnique({ where: { slug: p.slug } })) {
        productsSkipped++;
        continue;
      }
      const optionNotes = (p.options ?? []).map((o) => o.reviewNote).filter((n): n is string => Boolean(n));
      await prisma.product.create({
        data: {
          slug: p.slug,
          categoryId: category.id,
          nameFr: p.nameFr,
          nameEn: p.nameEn,
          descriptionFr: p.descriptionFr ?? null,
          descriptionEn: p.descriptionEn ?? null,
          basePriceCents: p.priceCents,
          vatRateBps: settings.defaultVatRateBps,
          status: "PENDING_APPROVAL",
          isAvailable: true,
          requiresKitchen: p.requiresKitchen ?? false,
          position: pi,
          allergensVerified: false,
          reviewNotes: [...new Set([...GLOBAL_REVIEW_NOTES, ...(p.reviewNotes ?? []), ...optionNotes])],
          sourceRef: MENU_SOURCE,
          inventory: { create: { trackStock: false } },
          variants: { create: (p.variants ?? []).map((v, vi) => ({ ...v, isDefault: v.isDefault ?? false, position: vi })) },
          options: {
            create: (p.options ?? []).map((o, oi) => ({
              key: o.key,
              nameFr: o.nameFr,
              nameEn: o.nameEn,
              selection: o.selection,
              required: o.required,
              minSelect: o.minSelect,
              maxSelect: o.maxSelect,
              position: oi,
              values: { create: o.values.map((v, vi) => ({ ...v, isDefault: v.isDefault ?? false, position: vi })) },
            })),
          },
        },
      });
      productsCreated++;
    }
  }
  return { categoriesCreated, productsCreated, productsSkipped };
}
