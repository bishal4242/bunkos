import type { MenuProduct } from "@/features/menu/types";

export function product(overrides: Partial<MenuProduct> = {}): MenuProduct {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "latte",
    categorySlug: "classiques",
    nameFr: "Latte",
    nameEn: "Latte",
    descriptionFr: null,
    descriptionEn: null,
    basePriceCents: 500,
    vatRateBps: 1000,
    status: "PUBLISHED",
    isAvailable: true,
    requiresKitchen: false,
    allergensVerified: false,
    allergens: [],
    variants: [],
    options: [
      {
        key: "plant-milk",
        nameFr: "Lait végétal",
        nameEn: "Plant-based milk",
        selection: "SINGLE",
        required: false,
        minSelect: 0,
        maxSelect: 1,
        values: [{ key: "plant-milk", nameFr: "Lait végétal", nameEn: "Plant milk", priceDeltaCents: 50, isDefault: false, isAvailable: true }],
      },
      {
        key: "extra-shot",
        nameFr: "Extra shot",
        nameEn: "Extra shot",
        selection: "SINGLE",
        required: false,
        minSelect: 0,
        maxSelect: 1,
        values: [{ key: "extra-shot", nameFr: "Extra shot", nameEn: "Extra shot", priceDeltaCents: 50, isDefault: false, isAvailable: true }],
      },
      {
        key: "syrup",
        nameFr: "Sirop",
        nameEn: "Syrup",
        selection: "SINGLE",
        required: false,
        minSelect: 0,
        maxSelect: 1,
        values: [{ key: "syrup", nameFr: "Sirop", nameEn: "Syrup", priceDeltaCents: 25, isDefault: false, isAvailable: true }],
      },
    ],
    imageUrl: null,
    imageAlt: null,
    featured: false,
    popular: false,
    dietaryTags: [],
    outOfStock: false,
    ...overrides,
  };
}

export const icedMatcha = (): MenuProduct =>
  product({
    id: "00000000-0000-4000-8000-000000000002",
    slug: "iced-matcha",
    nameFr: "Iced matcha",
    nameEn: "Iced matcha",
    basePriceCents: 550,
    variants: [
      { key: "original", nameFr: "Original", nameEn: "Original", priceCents: 550, isDefault: true, isAvailable: true },
      { key: "coco", nameFr: "Coco", nameEn: "Coconut", priceCents: 650, isDefault: false, isAvailable: true },
      { key: "mangue", nameFr: "Mangue", nameEn: "Mango", priceCents: 650, isDefault: false, isAvailable: false },
    ],
  });

export const breakfastBliss = (): MenuProduct =>
  product({
    id: "00000000-0000-4000-8000-000000000003",
    slug: "breakfast-bliss",
    nameFr: "Breakfast Bliss",
    nameEn: "Breakfast Bliss",
    basePriceCents: 1750,
    requiresKitchen: true,
    options: [
      {
        key: "toast",
        nameFr: "Toast",
        nameEn: "Toast",
        selection: "SINGLE",
        required: true,
        minSelect: 1,
        maxSelect: 1,
        values: [
          { key: "saumon", nameFr: "Toast saumon", nameEn: "Salmon toast", priceDeltaCents: 0, isDefault: true, isAvailable: true },
          { key: "avocat", nameFr: "Toast avocat", nameEn: "Avocado toast", priceDeltaCents: 0, isDefault: false, isAvailable: true },
        ],
      },
      {
        key: "orange-juice",
        nameFr: "Jus d'orange pressé",
        nameEn: "Orange juice",
        selection: "SINGLE",
        required: false,
        minSelect: 0,
        maxSelect: 1,
        values: [{ key: "orange-juice", nameFr: "Jus d'orange pressé en plus", nameEn: "Add OJ", priceDeltaCents: 250, isDefault: false, isAvailable: true }],
      },
    ],
  });
