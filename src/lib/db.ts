import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

// Optional runtime override of the SQLite datasource location. Production
// builds leave it unset and the generated client falls back to the schema URL
// (file:./dev.db). The test suite pins it to a disposable temp database.
const datasourceUrl = process.env.COMMERCE_OS_DATABASE_URL;

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error", "warn"],
    ...(datasourceUrl ? { datasourceUrl } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
