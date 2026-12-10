"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { requireStaffApi } from "@/lib/auth/session";
import { canAssignRole, canRevokeAccess, type Role } from "@/lib/auth/permissions";
import { supabaseAdmin } from "@/lib/auth/supabase-server";
import { ipHash } from "@/lib/security/request";
import {
  allergenAssignmentSchema,
  categorySchema,
  employeeInviteSchema,
  inventoryUpdateSchema,
  openingHoursSchema,
  productSchema,
  settingsSchema,
  tableSchema,
  uuidSchema,
} from "@/lib/validation/schemas";

/**
 * Admin Server Actions. Every action: (1) re-checks the caller's role and MFA on the server,
 * (2) validates input with Zod, (3) writes in a transaction where needed, (4) appends to the
 * audit log for sensitive changes. Next.js also verifies the Origin of Server Action requests.
 */

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function ip() {
  return ipHash(await headers());
}

function fail(error: unknown): ActionResult {
  if (error instanceof z.ZodError) return { ok: false, error: `Champs invalides : ${error.issues.map((i) => i.path.join(".")).join(", ")}` };
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, error: "Cette valeur existe déjà (doublon)." };
  if (error instanceof Error && "code" in error) return { ok: false, error: String((error as { code: string }).code) };
  return { ok: false, error: "Erreur inattendue." };
}

// ───────────────────────────── Menu approval ─────────────────────────────

export async function approveProduct(productId: string): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:approve");
    uuidSchema.parse(productId);
    await prisma.$transaction(async (tx) => {
      const p = await tx.product.update({
        where: { id: productId },
        data: { status: "PUBLISHED", approvedAt: new Date(), approvedByUserId: staff.userId },
        select: { categoryId: true, slug: true },
      });
      await tx.category.updateMany({ where: { id: p.categoryId, status: { in: ["DRAFT", "PENDING_APPROVAL"] } }, data: { status: "PUBLISHED" } });
      await audit({ actorUserId: staff.userId, action: "product.approved", entityType: "Product", entityId: productId, metadata: { slug: p.slug }, ipHash: await ip() }, tx);
    });
    revalidatePath("/admin/menu");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setProductStatus(productId: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED"): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi(status === "PUBLISHED" ? "menu:approve" : "menu:manage");
    uuidSchema.parse(productId);
    z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).parse(status);
    await prisma.product.update({ where: { id: productId }, data: { status, ...(status === "PUBLISHED" ? { approvedAt: new Date(), approvedByUserId: staff.userId } : {}) } });
    await audit({ actorUserId: staff.userId, action: `product.status_${status.toLowerCase()}`, entityType: "Product", entityId: productId, ipHash: await ip() });
    revalidatePath("/admin/products");
    revalidatePath("/admin/menu");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setProductAvailability(productId: string, isAvailable: boolean): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:manage");
    uuidSchema.parse(productId);
    await prisma.product.update({ where: { id: productId }, data: { isAvailable: z.boolean().parse(isAvailable) } });
    await audit({ actorUserId: staff.userId, action: "product.availability", entityType: "Product", entityId: productId, metadata: { isAvailable }, ipHash: await ip() });
    revalidatePath("/admin/products");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────────── Categories ─────────────────────────────

export async function saveCategory(id: string | null, input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:manage");
    const data = categorySchema.parse(input);
    const saved = id
      ? await prisma.category.update({ where: { id: uuidSchema.parse(id) }, data })
      : await prisma.category.create({ data: { ...data, status: "DRAFT" } });
    await audit({ actorUserId: staff.userId, action: id ? "category.updated" : "category.created", entityType: "Category", entityId: saved.id, metadata: { slug: saved.slug }, ipHash: await ip() });
    revalidatePath("/admin/categories");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setCategoryStatus(id: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED"): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi(status === "PUBLISHED" ? "menu:approve" : "menu:manage");
    await prisma.category.update({ where: { id: uuidSchema.parse(id) }, data: { status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).parse(status) } });
    await audit({ actorUserId: staff.userId, action: `category.status_${status.toLowerCase()}`, entityType: "Category", entityId: id, ipHash: await ip() });
    revalidatePath("/admin/categories");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────────── Products ─────────────────────────────

/**
 * Create or update a product with its variants and options. Price changes never affect past
 * orders (they keep their own snapshot) and are recorded in the audit log with old → new.
 */
export async function saveProduct(id: string | null, input: unknown): Promise<ActionResult & { id?: string }> {
  try {
    const staff = await requireStaffApi("menu:manage");
    const data = productSchema.parse(input);
    const savedId = await prisma.$transaction(async (tx) => {
      const before = id ? await tx.product.findUnique({ where: { id: uuidSchema.parse(id) }, select: { basePriceCents: true, vatRateBps: true, status: true } }) : null;
      if (id && !before) throw Object.assign(new Error("not found"), { code: "PRODUCT_NOT_FOUND" });
      const core = {
        slug: data.slug,
        categoryId: data.categoryId,
        nameFr: data.nameFr,
        nameEn: data.nameEn,
        descriptionFr: data.descriptionFr ?? null,
        descriptionEn: data.descriptionEn ?? null,
        ingredientsFr: data.ingredientsFr ?? null,
        ingredientsEn: data.ingredientsEn ?? null,
        basePriceCents: data.basePriceCents,
        vatRateBps: data.vatRateBps,
        isAvailable: data.isAvailable,
        requiresKitchen: data.requiresKitchen,
        featured: data.featured,
        popular: data.popular,
        position: data.position,
        prepMinutes: data.prepMinutes ?? null,
        dietaryTags: data.dietaryTags,
      };
      const product = id
        ? await tx.product.update({ where: { id }, data: core })
        : await tx.product.create({ data: { ...core, status: "DRAFT", inventory: { create: {} } } });

      // Replace variants and options wholesale (orders keep snapshots, so this is safe).
      await tx.productVariant.deleteMany({ where: { productId: product.id } });
      await tx.productOption.deleteMany({ where: { productId: product.id } });
      if (data.variants.length) {
        await tx.productVariant.createMany({ data: data.variants.map((v, i) => ({ ...v, productId: product.id, position: i })) });
      }
      for (const [i, o] of data.options.entries()) {
        await tx.productOption.create({
          data: {
            productId: product.id,
            key: o.key,
            nameFr: o.nameFr,
            nameEn: o.nameEn,
            selection: o.selection,
            required: o.required,
            minSelect: o.minSelect,
            maxSelect: o.maxSelect,
            position: i,
            values: { create: o.values.map((v, j) => ({ ...v, position: j })) },
          },
        });
      }
      const metadata: Prisma.InputJsonObject = before
        ? { slug: data.slug, priceFrom: before.basePriceCents, priceTo: data.basePriceCents, vatFrom: before.vatRateBps, vatTo: data.vatRateBps }
        : { slug: data.slug, price: data.basePriceCents };
      await audit({ actorUserId: staff.userId, action: id ? (before?.basePriceCents !== data.basePriceCents ? "product.price_changed" : "product.updated") : "product.created", entityType: "Product", entityId: product.id, metadata, ipHash: await ip() }, tx);
      return product.id;
    });
    revalidatePath("/admin/products");
    return { ok: true, id: savedId };
  } catch (e) {
    return fail(e);
  }
}

/** Allergen declaration: explicit verification by a manager is required to show allergens to customers. */
export async function saveAllergens(input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:approve");
    const data = allergenAssignmentSchema.parse(input);
    const allergens = await prisma.allergen.findMany({ where: { code: { in: data.allergens.map((a) => a.code) } } });
    if (allergens.length !== data.allergens.length) return { ok: false, error: "Code allergène inconnu." };
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.productAllergen.deleteMany({ where: { productId: data.productId } });
      await tx.productAllergen.createMany({
        data: data.allergens.map((a) => ({ productId: data.productId, allergenId: allergens.find((x) => x.code === a.code)!.id, presence: a.presence, verifiedAt: now, verifiedByUserId: staff.userId })),
      });
      const p = await tx.product.findUniqueOrThrow({ where: { id: data.productId }, select: { reviewNotes: true } });
      await tx.product.update({ where: { id: data.productId }, data: { allergensVerified: true, reviewNotes: p.reviewNotes.filter((n) => !n.startsWith("Allergènes")) } });
      await audit({ actorUserId: staff.userId, action: "product.allergens_verified", entityType: "Product", entityId: data.productId, metadata: { allergens: data.allergens }, ipHash: await ip() }, tx);
    });
    revalidatePath(`/admin/products/${data.productId}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function resolveReviewNote(productId: string, note: string): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:approve");
    const p = await prisma.product.findUniqueOrThrow({ where: { id: uuidSchema.parse(productId) }, select: { reviewNotes: true } });
    await prisma.product.update({ where: { id: productId }, data: { reviewNotes: p.reviewNotes.filter((n) => n !== note) } });
    await audit({ actorUserId: staff.userId, action: "product.review_note_resolved", entityType: "Product", entityId: productId, metadata: { note }, ipHash: await ip() });
    revalidatePath("/admin/menu");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

/** Upload to Supabase Storage. The uploader must confirm BUNA holds the rights to the photo. */
export async function uploadProductImage(form: FormData): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:manage");
    const productId = uuidSchema.parse(form.get("productId"));
    const file = form.get("file");
    if (form.get("rights") !== "on") return { ok: false, error: "Confirmez que BUNA détient les droits sur cette photo." };
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Fichier manquant." };
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return { ok: false, error: "Formats acceptés : JPEG, PNG, WebP, AVIF." };
    if (file.size > 5 * 1024 * 1024) return { ok: false, error: "5 Mo maximum." };
    const ext = file.type.split("/")[1];
    const path = `products/${productId}/${crypto.randomUUID()}.${ext}`;
    const bucket = env().PRODUCT_IMAGES_BUCKET;
    const storage = supabaseAdmin().storage.from(bucket);
    const { error } = await storage.upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
    if (error) return { ok: false, error: "Échec de l'envoi." };
    const { data } = storage.getPublicUrl(path);
    const alt = z.string().trim().min(1).max(160).parse(form.get("alt") || "Photo produit");
    const count = await prisma.productImage.count({ where: { productId } });
    await prisma.productImage.create({ data: { productId, storagePath: path, url: data.publicUrl, altFr: alt, altEn: alt, position: count, rightsConfirmed: true } });
    await audit({ actorUserId: staff.userId, action: "product.image_uploaded", entityType: "Product", entityId: productId, metadata: { path }, ipHash: await ip() });
    revalidatePath(`/admin/products/${productId}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteProductImage(imageId: string): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("menu:manage");
    const img = await prisma.productImage.delete({ where: { id: uuidSchema.parse(imageId) } });
    await supabaseAdmin().storage.from(env().PRODUCT_IMAGES_BUCKET).remove([img.storagePath]);
    await audit({ actorUserId: staff.userId, action: "product.image_deleted", entityType: "Product", entityId: img.productId, ipHash: await ip() });
    revalidatePath(`/admin/products/${img.productId}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────────── Inventory ─────────────────────────────

export async function updateInventory(input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("inventory:manage");
    const data = inventoryUpdateSchema.parse(input);
    await prisma.$transaction(async (tx) => {
      await tx.inventory.upsert({
        where: { productId: data.productId },
        update: { trackStock: data.trackStock, quantity: data.quantity, lowStockThreshold: data.lowStockThreshold },
        create: data,
      });
      // Restocking a tracked product makes it orderable again.
      if (data.trackStock && data.quantity > 0) await tx.product.update({ where: { id: data.productId }, data: { isAvailable: true } });
      await audit({ actorUserId: staff.userId, action: "inventory.updated", entityType: "Product", entityId: data.productId, metadata: data, ipHash: await ip() }, tx);
    });
    revalidatePath("/admin/inventory");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────────── Tables ─────────────────────────────

export async function saveTable(id: string | null, input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("tables:manage");
    const data = tableSchema.parse(input);
    const t = id ? await prisma.coffeeTable.update({ where: { id: uuidSchema.parse(id) }, data }) : await prisma.coffeeTable.create({ data });
    await audit({ actorUserId: staff.userId, action: id ? "table.updated" : "table.created", entityType: "CoffeeTable", entityId: t.id, metadata: data, ipHash: await ip() });
    revalidatePath("/admin/tables");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setTableStatus(id: string, status: "ACTIVE" | "DISABLED"): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("tables:manage");
    await prisma.$transaction(async (tx) => {
      await tx.coffeeTable.update({ where: { id: uuidSchema.parse(id) }, data: { status: z.enum(["ACTIVE", "DISABLED"]).parse(status) } });
      if (status === "DISABLED") await tx.tableSession.updateMany({ where: { tableId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await audit({ actorUserId: staff.userId, action: `table.${status.toLowerCase()}`, entityType: "CoffeeTable", entityId: id, ipHash: await ip() }, tx);
    });
    revalidatePath("/admin/tables");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Table occupancy is tracked separately from order status (employees can update it). */
export async function setOccupancy(id: string, occupancy: "FREE" | "OCCUPIED" | "NEEDS_CLEANING"): Promise<ActionResult> {
  try {
    await requireStaffApi("tables:occupancy");
    const value = z.enum(["FREE", "OCCUPIED", "NEEDS_CLEANING"]).parse(occupancy);
    await prisma.coffeeTable.update({ where: { id: uuidSchema.parse(id) }, data: { occupancy: value, occupiedSince: value === "OCCUPIED" ? new Date() : null } });
    if (value === "FREE") await prisma.tableSession.updateMany({ where: { tableId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    revalidatePath("/admin/tables");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────────── Employees ─────────────────────────────

export async function inviteEmployee(input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("employees:manage");
    const data = employeeInviteSchema.parse(input);
    if (!canAssignRole({ role: staff.role, userId: staff.userId }, { userId: "new", currentRole: null }, data.role)) return { ok: false, error: "Votre rôle ne permet pas d'attribuer ce rôle." };
    const email = data.email.toLowerCase();
    if (await prisma.user.findUnique({ where: { email } })) return { ok: false, error: "Un compte existe déjà pour cet e-mail." };
    const { data: invited, error } = await supabaseAdmin().auth.admin.inviteUserByEmail(email, { redirectTo: `${env().APP_URL}/staff/login` });
    const authUser = invited?.user;
    if (error || !authUser) return { ok: false, error: "Invitation impossible." };
    const role = await prisma.role.findUniqueOrThrow({ where: { key: data.role } });
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { authUserId: authUser.id, email, displayName: data.displayName, employee: { create: { roleId: role.id } } } });
      await audit({ actorUserId: staff.userId, action: "employee.invited", entityType: "User", entityId: user.id, metadata: { role: data.role }, ipHash: await ip() }, tx);
    });
    revalidatePath("/admin/employees");
    return { ok: true, message: "Invitation envoyée." };
  } catch (e) {
    return fail(e);
  }
}

export async function changeRole(userId: string, newRole: Role): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("employees:manage");
    const target = await prisma.employee.findUnique({ where: { userId: uuidSchema.parse(userId) }, include: { role: true } });
    if (!target) return { ok: false, error: "Employé introuvable." };
    const role = z.enum(["OWNER", "ADMIN", "EMPLOYEE"]).parse(newRole);
    if (!canAssignRole({ role: staff.role, userId: staff.userId }, { userId, currentRole: target.role.key }, role)) return { ok: false, error: "Changement de rôle non autorisé." };
    if (target.role.key === "OWNER" && role !== "OWNER") {
      const owners = await prisma.employee.count({ where: { role: { key: "OWNER" }, active: true } });
      if (owners <= 1) return { ok: false, error: "Il doit rester au moins un propriétaire actif." };
    }
    const roleRow = await prisma.role.findUniqueOrThrow({ where: { key: role } });
    await prisma.employee.update({ where: { userId }, data: { roleId: roleRow.id } });
    await audit({ actorUserId: staff.userId, action: "employee.role_changed", entityType: "User", entityId: userId, metadata: { from: target.role.key, to: role }, ipHash: await ip() });
    revalidatePath("/admin/employees");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeEmployee(userId: string): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("employees:manage");
    const target = await prisma.employee.findUnique({ where: { userId: uuidSchema.parse(userId) }, include: { role: true, user: true } });
    if (!target) return { ok: false, error: "Employé introuvable." };
    if (!canRevokeAccess({ role: staff.role, userId: staff.userId }, { userId, role: target.role.key })) return { ok: false, error: "Révocation non autorisée." };
    await prisma.employee.update({ where: { userId }, data: { active: false, revokedAt: new Date() } });
    // Also end their Supabase sessions immediately.
    await supabaseAdmin().auth.admin.signOut(target.user.authUserId).catch(() => undefined);
    await supabaseAdmin().auth.admin.updateUserById(target.user.authUserId, { ban_duration: "876000h" }).catch(() => undefined);
    await audit({ actorUserId: staff.userId, action: "employee.revoked", entityType: "User", entityId: userId, ipHash: await ip() });
    revalidatePath("/admin/employees");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ───────────────────────────── Settings ─────────────────────────────

export async function saveSettings(input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("settings:manage");
    const data = settingsSchema.parse(input);
    const before = await prisma.businessSettings.findUnique({ where: { id: 1 } });
    await prisma.businessSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
    await audit({ actorUserId: staff.userId, action: "settings.updated", entityType: "BusinessSettings", entityId: "1", metadata: { before: before ? JSON.parse(JSON.stringify(before)) : null, after: data }, ipHash: await ip() });
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveOpeningHours(input: unknown): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("settings:manage");
    const rows = openingHoursSchema.parse(input);
    await prisma.$transaction(async (tx) => {
      for (const r of rows) {
        await tx.openingHours.upsert({ where: { scope_weekday: { scope: r.scope, weekday: r.weekday } }, update: r, create: r });
      }
      await audit({ actorUserId: staff.userId, action: "hours.updated", entityType: "OpeningHours", metadata: { rows }, ipHash: await ip() }, tx);
    });
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function resolvePrivacyRequest(id: string, status: "COMPLETED" | "REJECTED"): Promise<ActionResult> {
  try {
    const staff = await requireStaffApi("privacy:manage");
    await prisma.privacyRequest.update({ where: { id: uuidSchema.parse(id) }, data: { status: z.enum(["COMPLETED", "REJECTED"]).parse(status), resolvedAt: new Date() } });
    await audit({ actorUserId: staff.userId, action: `privacy.${status.toLowerCase()}`, entityType: "PrivacyRequest", entityId: id, ipHash: await ip() });
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
