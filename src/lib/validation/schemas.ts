import { z } from "zod";

/** Request schemas. Every external input is parsed with one of these before use. */

const slug = z.string().min(1).max(80).regex(/^[a-z0-9-]+$/);
const key = z.string().min(1).max(60).regex(/^[a-z0-9-]+$/);

export const cartLineSchema = z
  .object({
    productSlug: slug,
    variantKey: key.nullish(),
    options: z.record(key, z.array(key).max(10)).default({}),
    quantity: z.number().int().min(1).max(20),
  })
  .strict();

export const createOrderSchema = z
  .object({
    type: z.enum(["DINE_IN", "TAKEAWAY"]),
    lines: z.array(cartLineSchema).min(1).max(30),
    locale: z.enum(["fr", "en"]).default("fr"),
    customerNote: z.string().trim().max(280).optional(),
    // Deliberately no price, total, table id or status fields: .strict() rejects them.
  })
  .strict();
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const idempotencyKeySchema = z.string().uuid();

export const uuidSchema = z.string().uuid();

export const orderAccessSchema = z.object({ orderId: z.string().uuid(), accessToken: z.string().min(32).max(64) });

export const kitchenTransitionSchema = z
  .object({
    to: z.enum(["ACCEPTED", "PREPARING", "READY", "COMPLETED"]),
  })
  .strict();

export const reportUnavailableSchema = z.object({ orderItemId: z.string().uuid(), note: z.string().max(200).optional() }).strict();

export const cancelOrderSchema = z.object({ reason: z.string().trim().min(3).max(300), refund: z.boolean().default(true) }).strict();

export const refundSchema = z
  .object({
    paymentId: z.string().uuid(),
    amountCents: z.number().int().positive().max(100_000_00),
    reason: z.string().trim().min(3).max(300),
  })
  .strict();

const localizedName = { nameFr: z.string().trim().min(1).max(120), nameEn: z.string().trim().min(1).max(120) };

export const categorySchema = z
  .object({
    slug,
    ...localizedName,
    descriptionFr: z.string().trim().max(500).optional(),
    descriptionEn: z.string().trim().max(500).optional(),
    position: z.coerce.number().int().min(0).max(999),
  })
  .strict();

export const optionValueSchema = z.object({
  key,
  ...localizedName,
  priceDeltaCents: z.number().int().min(0).max(100_00),
  isDefault: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
});

export const optionGroupSchema = z
  .object({
    key,
    ...localizedName,
    selection: z.enum(["SINGLE", "MULTIPLE"]),
    required: z.boolean(),
    minSelect: z.number().int().min(0).max(10),
    maxSelect: z.number().int().min(1).max(10),
    values: z.array(optionValueSchema).min(1).max(30),
  })
  .refine((o) => o.maxSelect >= o.minSelect, { message: "maxSelect must be ≥ minSelect" });

export const variantSchema = z.object({
  key,
  ...localizedName,
  priceCents: z.number().int().min(0).max(1_000_00),
  isDefault: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
});

export const productSchema = z
  .object({
    slug,
    categoryId: z.string().uuid(),
    ...localizedName,
    descriptionFr: z.string().trim().max(1000).nullish(),
    descriptionEn: z.string().trim().max(1000).nullish(),
    ingredientsFr: z.string().trim().max(1000).nullish(),
    ingredientsEn: z.string().trim().max(1000).nullish(),
    basePriceCents: z.number().int().min(0).max(1_000_00),
    vatRateBps: z.number().int().min(0).max(10_000),
    isAvailable: z.boolean(),
    requiresKitchen: z.boolean(),
    featured: z.boolean(),
    popular: z.boolean(),
    position: z.number().int().min(0).max(999),
    prepMinutes: z.number().int().min(0).max(120).nullish(),
    dietaryTags: z.array(z.string().max(40)).max(10),
    variants: z.array(variantSchema).max(12),
    options: z.array(optionGroupSchema).max(12),
  })
  .strict();
export type ProductInput = z.infer<typeof productSchema>;

export const allergenAssignmentSchema = z
  .object({
    productId: z.string().uuid(),
    allergens: z.array(z.object({ code: z.string().max(20), presence: z.enum(["CONTAINS", "MAY_CONTAIN"]) })).max(14),
    verified: z.literal(true),
  })
  .strict();

export const tableSchema = z
  .object({
    number: z.coerce.number().int().min(1).max(999),
    label: z.string().trim().max(60).optional(),
    seats: z.coerce.number().int().min(1).max(30),
  })
  .strict();

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const openingHoursSchema = z.array(
  z.object({ scope: z.enum(["SHOP", "KITCHEN"]), weekday: z.number().int().min(1).max(7), opensAt: hhmm, closesAt: hhmm, closed: z.boolean() }),
);

export const settingsSchema = z
  .object({
    acceptOrders: z.boolean(),
    acceptTakeaway: z.boolean(),
    acceptDineIn: z.boolean(),
    requireNetworkAuth: z.boolean(),
    defaultVatRateBps: z.number().int().min(0).max(10_000),
    vatVerified: z.boolean(),
    dineInPrepMinutes: z.number().int().min(1).max(120),
    takeawayPrepMinutes: z.number().int().min(1).max(120),
    perItemPrepMinutes: z.number().int().min(0).max(30),
    orderPaymentTtlMin: z.number().int().min(10).max(120),
    tableSessionHours: z.number().int().min(1).max(12),
    networkSessionMin: z.number().int().min(15).max(480),
    retentionDays: z.number().int().min(30).max(3650),
  })
  .strict();

export const employeeInviteSchema = z
  .object({ email: z.string().email().max(200), displayName: z.string().trim().min(1).max(80), role: z.enum(["OWNER", "ADMIN", "EMPLOYEE"]) })
  .strict();

export const privacyRequestSchema = z
  .object({ type: z.enum(["ACCESS", "DELETION"]), contactEmail: z.string().email().max(200), details: z.string().trim().max(2000).optional() })
  .strict();

export const inventoryUpdateSchema = z
  .object({ productId: z.string().uuid(), trackStock: z.boolean(), quantity: z.number().int().min(-1000).max(100_000), lowStockThreshold: z.number().int().min(0).max(1000) })
  .strict();
