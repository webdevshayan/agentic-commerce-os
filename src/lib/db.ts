import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

// Optional runtime override of the SQLite datasource location, composed at
// the 2026-12-16 merge of #6 with main: DATABASE_URL is the standard Prisma
// override the security suite sets; COMMERCE_OS_DATABASE_URL is the repo's
// own name the unit-test helper sets. Production builds leave both unset and
// the generated client falls back to the schema URL (file:./dev.db).
const datasourceUrl =
  process.env.DATABASE_URL ?? process.env.COMMERCE_OS_DATABASE_URL;
export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error", "warn"],
    ...(datasourceUrl ? { datasourceUrl } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
