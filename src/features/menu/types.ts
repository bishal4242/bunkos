/** Framework-free menu shapes used by pricing and by the customer UI. */

export type PublishState = "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED" | "ARCHIVED";

export type MenuOptionValue = {
  key: string;
  nameFr: string;
  nameEn: string;
  priceDeltaCents: number;
  isDefault: boolean;
  isAvailable: boolean;
};

export type MenuOption = {
  key: string;
  nameFr: string;
  nameEn: string;
  selection: "SINGLE" | "MULTIPLE";
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: MenuOptionValue[];
};

export type MenuVariant = {
  key: string;
  nameFr: string;
  nameEn: string;
  priceCents: number;
  isDefault: boolean;
  isAvailable: boolean;
};

export type MenuAllergen = { code: string; nameFr: string; nameEn: string; presence: "CONTAINS" | "MAY_CONTAIN" };

export type MenuProduct = {
  id: string;
  slug: string;
  categorySlug: string;
  nameFr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
  basePriceCents: number;
  vatRateBps: number;
  status: PublishState;
  isAvailable: boolean;
  requiresKitchen: boolean;
  allergensVerified: boolean;
  allergens: MenuAllergen[];
  variants: MenuVariant[];
  options: MenuOption[];
  imageUrl: string | null;
  imageAlt: string | null;
  featured: boolean;
  popular: boolean;
  dietaryTags: string[];
  /** Out of stock according to tracked inventory. */
  outOfStock: boolean;
};

export type MenuCategory = {
  slug: string;
  nameFr: string;
  nameEn: string;
  products: MenuProduct[];
};

export type Locale = "fr" | "en";

export function localized<T extends { nameFr: string; nameEn: string }>(entity: T, locale: Locale): string {
  return locale === "en" ? entity.nameEn || entity.nameFr : entity.nameFr;
}

export function localizedDescription(
  entity: { descriptionFr: string | null; descriptionEn: string | null },
  locale: Locale,
): string | null {
  return locale === "en" ? (entity.descriptionEn ?? entity.descriptionFr) : entity.descriptionFr;
}
