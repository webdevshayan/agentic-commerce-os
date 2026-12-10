import { db } from "../db";
import { daysAgo, normalizeAddress, type DbLike } from "./shared";
import { ensureRestockTask } from "./restock";
import { unitsByProductSince } from "./shared";
import { flagOrderForReview } from "./fraud";

/**
 * Automation hook: after stock changes (checkout, cancellation), make sure any
 * product that dropped to or below its reorder point has an open restock task.
 */
export async function syncRestockForProducts(productIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(productIds));
  if (uniqueIds.length === 0) return 0;

  const products = await db.product.findMany({ where: { id: { in: uniqueIds } } });
  const units = await unitsByProductSince(14);

  let created = 0;
  for (const p of products) {
    const task = await ensureRestockTask(db, p, units.get(p.id) ?? 0);
    if (task) created += 1;
  }
  return created;
}

/**
 * Automation hook: run right after a new order is placed. Checks order
 * velocity (24h window) and shipping/billing mismatch, then files deduped
 * FraudFlag rows. Pass a transaction client so the flags commit atomically
 * with the order; defaults to the shared client for legacy callers.
 * Returns the list of rules that fired.
 */
export async function checkOrderFraudSignals(
  orderId: string,
  client: DbLike = db
): Promise<string[]> {
  const order = await client.order.findUnique({ where: { id: orderId } });
  if (!order) return [];

  const fired: string[] = [];

  const recentOrders = await client.order.findMany({
    where: { email: order.email, createdAt: { gte: daysAgo(1) } },
    include: { items: { select: { qty: true } } },
  });
  const units = recentOrders.reduce(
    (sum, o) => sum + o.items.reduce((s, it) => s + it.qty, 0),
    0
  );

  if (recentOrders.length >= 4 || units >= 12) {
    const created = await flagOrderForReview(
      order.id,
      order.email,
      "order_velocity",
      `${recentOrders.length} order(s) / ${units} unit(s) from this email within 24h`,
      units >= 20 ? "high" : "medium",
      client
    );
    if (created) fired.push("order_velocity");
  }

  if (
    order.billingAddress &&
    normalizeAddress(order.shippingAddress) !== normalizeAddress(order.billingAddress)
  ) {
    const created = await flagOrderForReview(
      order.id,
      order.email,
      "address_mismatch",
      `Shipping ("${order.shippingAddress}") and billing ("${order.billingAddress}") addresses differ`,
      "medium",
      client
    );
    if (created) fired.push("address_mismatch");
  }

  return fired;
}
