/**
 * Seed: roles, EU allergen reference list, business settings, published opening hours,
 * and the BUNA menu imported as PENDING_APPROVAL (invisible to customers until approved).
 * Idempotent: safe to run more than once; it never overwrites edits made in the admin.
 *
 *   pnpm db:seed
 */
import { PrismaClient } from "@prisma/client";
import { importBunaMenu } from "../scripts/menu-importer";
import { BUNA_HOURS, EU_ALLERGENS } from "./data/buna-menu";

const prisma = new PrismaClient();

async function main() {
  const roles = [
    { key: "OWNER" as const, label: "Propriétaire", description: "Accès complet, paramètres de l'établissement" },
    { key: "ADMIN" as const, label: "Administrateur", description: "Menu, tables, remboursements, rapports, équipe" },
    { key: "EMPLOYEE" as const, label: "Employé", description: "Tableau cuisine et préparation des commandes" },
  ];
  for (const r of roles) await prisma.role.upsert({ where: { key: r.key }, update: {}, create: r });

  for (const a of EU_ALLERGENS) await prisma.allergen.upsert({ where: { code: a.code }, update: {}, create: { ...a } });

  await prisma.businessSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  for (const scope of ["SHOP", "KITCHEN"] as const) {
    for (const h of BUNA_HOURS[scope]) {
      await prisma.openingHours.upsert({
        where: { scope_weekday: { scope, weekday: h.weekday } },
        update: {},
        create: { scope, weekday: h.weekday, opensAt: h.opensAt, closesAt: h.closesAt },
      });
    }
  }

  const report = await importBunaMenu(prisma);
  console.log(`Menu import: ${report.categoriesCreated} categories, ${report.productsCreated} products created, ${report.productsSkipped} already present.`);
  console.log("All imported products are PENDING_APPROVAL. Review them in /admin/menu before they appear to customers.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
