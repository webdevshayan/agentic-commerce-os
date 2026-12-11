import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

// DATABASE_URL, when set, overrides the schema's default (file:./dev.db) -
// the standard Prisma override used by deployments and the security test
// suite (which always runs against a throwaway SQLite file). Unset = the
// schema literal applies, so local dev is unchanged.
export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error", "warn"],
    ...(process.env.DATABASE_URL ? { datasourceUrl: process.env.DATABASE_URL } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
