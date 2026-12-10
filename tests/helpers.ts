/**
 * Test bootstrap for the API route-handler suite.
 *
 * Each test file runs in its own node:test process. Importing this module
 * (before any route module) pins the shared Prisma client to a disposable
 * temp SQLite database, pushes the real schema into it, and exposes helpers
 * to build requests and reset state between tests.
 *
 * No new dependencies: node:test (built-in) + tsx (already a devDependency)
 * + the existing @prisma/client and next/server packages.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";

// Must happen before any module that imports @/lib/db is evaluated.
const testDir = mkdtempSync(path.join(tmpdir(), "commerce-os-tests-"));
const testDbFile = path.join(testDir, "test.db");
process.env.COMMERCE_OS_DATABASE_URL = `file:${testDbFile}`;

// Push the real prisma/schema.prisma into the temp DB. prisma db push no
// longer accepts --url (Prisma 6.19), so the schema is copied to the temp
// dir with only the datasource URL replaced; the source schema is untouched.
const schemaSource = readFileSync(path.resolve(__dirname, "../prisma/schema.prisma"), "utf8");
const schemaCopy = schemaSource.replace(
  /url\s*=\s*"file:[^"]*"/,
  `url = "file:${testDbFile}"`
);
writeFileSync(path.join(testDir, "schema.prisma"), schemaCopy);
execFileSync("npx", ["prisma", "db", "push", "--skip-generate", "--schema", path.join(testDir, "schema.prisma")], {
  stdio: "pipe",
  cwd: path.resolve(__dirname, ".."),
});

/** Client pinned to the temp DB for seeding and assertions. */
export const testDb = new PrismaClient({
  datasourceUrl: `file:${testDbFile}`,
});

/** Wipe all tables (dependencies respect the schema cascade rules). */
export async function resetDb(): Promise<void> {
  await testDb.fraudFlagAction.deleteMany();
  await testDb.checkoutIdempotency.deleteMany();
  await testDb.fraudFlag.deleteMany();
  await testDb.order.deleteMany(); // cascades items + events
  await testDb.customer.deleteMany();
  await testDb.product.deleteMany();
  await testDb.category.deleteMany();
}

export function jsonPost(
  url: string,
  body: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

export function jsonPatch(
  url: string,
  body: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

export interface SeededProduct {
  id: string;
  name: string;
  priceCents: number;
  stock: number;
}

/** Minimal catalog seed used by the checkout tests. */
export async function seedCatalog(
  products: Array<{
    slug: string;
    name: string;
    priceCents: number;
    stock: number;
  }>
): Promise<SeededProduct[]> {
  const category = await testDb.category.create({
    data: { name: "Test category", slug: `cat-${Math.random().toString(36).slice(2, 10)}` },
  });
  const out: SeededProduct[] = [];
  for (const p of products) {
    const created = await testDb.product.create({
      data: {
        slug: `${p.slug}-${Math.random().toString(36).slice(2, 8)}`,
        name: p.name,
        categoryId: category.id,
        priceCents: p.priceCents,
        costCents: Math.floor(p.priceCents / 2),
        stock: p.stock,
      },
    });
    out.push({ id: created.id, name: created.name, priceCents: p.priceCents, stock: p.stock });
  }
  return out;
}

export interface SeededOrderAndFlag {
  orderId: string;
  flagId: string;
  flagStatus: string;
}

/** Minimal order + open fraud flag used by the fraud-audit tests. */
export async function seedOrderWithFlag(
  flagOverrides: Partial<{ status: string; rule: string }> = {}
): Promise<SeededOrderAndFlag> {
  const customer = await testDb.customer.create({
    data: { email: "flagged@example.com", name: "Flagged Customer" },
  });
  const order = await testDb.order.create({
    data: {
      code: `ORD-SEED-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      customerId: customer.id,
      email: customer.email,
      status: "PLACED",
      shippingName: customer.name,
      shippingAddress: "1 Main St",
      totalCents: 1999,
    },
  });
  const flag = await testDb.fraudFlag.create({
    data: {
      orderId: order.id,
      email: customer.email,
      rule: flagOverrides.rule ?? "order_velocity",
      detail: "seeded flag",
      severity: "medium",
      status: flagOverrides.status ?? "open",
    },
  });
  return { orderId: order.id, flagId: flag.id, flagStatus: flag.status };
}
