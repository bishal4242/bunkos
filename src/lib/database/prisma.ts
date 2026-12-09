import "server-only";
import { PrismaClient } from "@prisma/client";

/**
 * One PrismaClient per server instance. DATABASE_URL must be the *pooled* connection
 * (Supabase pooler, port 6543, `?pgbouncer=true&connection_limit=1` on Vercel).
 * Migrations use DIRECT_URL (see prisma/schema.prisma).
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Falls back to the Vercel Supabase integration's pooled Prisma URL.
    datasourceUrl: process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
