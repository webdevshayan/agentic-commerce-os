import { Prisma, PrismaClient, type Product } from "@prisma/client";
import { db } from "../db";

export type DbLike = PrismaClient | Prisma.TransactionClient;
export type ProductLike = Pick<Product, "leadTimeDays" | "stock">;

export function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function normalizeAddress(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Units sold per product since `days` days ago, excluding cancelled orders. */
export async function unitsByProductSince(days: number): Promise<Map<string, number>> {
  const rows = await db.orderItem.groupBy({
    by: ["productId"],
    _sum: { qty: true },
    where: {
      order: { createdAt: { gte: daysAgo(days) }, status: { not: "CANCELLED" } },
    },
  });
  return new Map(rows.map((r) => [r.productId, r._sum.qty ?? 0]));
}

/**
 * Reorder point: expected demand during supplier lead time plus a small
 * safety buffer of 3 units.
 */
export function reorderPointFor(product: ProductLike, units14d: number): number {
  const avgDaily = units14d / 14;
  return Math.ceil(avgDaily * product.leadTimeDays) + 3;
}

/** Suggested restock quantity: cover lead time + 14 days of demand. */
export function suggestedRestockQty(product: ProductLike, units14d: number): number {
  const avgDaily = units14d / 14;
  const target = Math.ceil(avgDaily * (product.leadTimeDays + 14));
  return Math.max(target - product.stock, 10);
}
