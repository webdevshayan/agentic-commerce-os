import { db } from "../db";
import {
  type DbLike,
  type ProductLike,
  reorderPointFor,
  suggestedRestockQty,
  unitsByProductSince,
} from "./shared";

/**
 * Create a restock task for a product that is at or below its reorder point.
 * Returns the created task or null when stock is healthy or an open task
 * already exists (dedupe).
 */
export async function ensureRestockTask(
  client: DbLike,
  product: ProductLike & { id: string; name: string; leadTimeDays: number },
  units14d: number
) {
  const reorderPoint = reorderPointFor(product, units14d);
  if (product.stock > reorderPoint) return null;

  const open = await client.restockTask.findFirst({
    where: { productId: product.id, status: "open" },
  });
  if (open) return null;

  const qty = suggestedRestockQty(product, units14d);
  return client.restockTask.create({
    data: {
      productId: product.id,
      qty,
      status: "open",
      reason: `Stock ${product.stock} is at or below reorder point ${reorderPoint} (avg daily sales ${(units14d / 14).toFixed(2)} over 14d, lead time ${product.leadTimeDays}d)`,
    },
  });
}

export async function runRestockAgent() {
  const products = await db.product.findMany({ where: { active: true } });
  const units = await unitsByProductSince(14);

  const created: { product: string; qty: number; reorderPoint: number; stock: number }[] = [];
  const reorderPoints: { name: string; stock: number; reorderPoint: number; units14d: number }[] = [];

  for (const p of products) {
    const units14d = units.get(p.id) ?? 0;
    const reorderPoint = reorderPointFor(p, units14d);
    if (p.stock <= reorderPoint) {
      reorderPoints.push({
        name: p.name,
        stock: p.stock,
        reorderPoint,
        units14d,
      });
    }
    const task = await ensureRestockTask(db, p, units14d);
    if (task) {
      created.push({ product: p.name, qty: task.qty, reorderPoint, stock: p.stock });
    }
  }

  const openTasks = await db.restockTask.count({ where: { status: "open" } });

  return {
    summary: `${created.length} restock task(s) created - ${openTasks} open task(s) in total`,
    evaluated: products.length,
    created,
    belowReorderPoint: reorderPoints,
    openTasks,
  };
}
