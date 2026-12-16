import { db } from "../db";
import { daysAgo, normalizeAddress, type DbLike } from "./shared";

const VELOCITY_WINDOW_DAYS = 2;
const VELOCITY_ORDER_THRESHOLD = 5;
const VELOCITY_UNIT_THRESHOLD = 15;
const VELOCITY_HIGH_UNIT_THRESHOLD = 25;

async function hasOpenFlag(email: string, rule: string, client: DbLike): Promise<boolean> {
  const existing = await client.fraudFlag.findFirst({
    where: { email, rule, status: "open" },
  });
  return Boolean(existing);
}

/** Create a deduped fraud flag for an order. Returns the flag id or null. */
export async function flagOrderForReview(
  orderId: string,
  email: string,
  rule: string,
  detail: string,
  severity: "high" | "medium" | "low",
  client: DbLike = db
): Promise<string | null> {
  if (await hasOpenFlag(email, rule, client)) return null;
  const flag = await client.fraudFlag.create({
    data: { orderId, email, rule, detail, severity, status: "open" },
  });
  return flag.id;
}

export async function runFraudWatchAgent() {
  // Rule 1: order velocity - bursts from a single email inside the window.
  const recentOrders = await db.order.findMany({
    where: { createdAt: { gte: daysAgo(VELOCITY_WINDOW_DAYS) } },
    include: { items: { select: { qty: true } } },
    orderBy: { createdAt: "asc" },
  });

  const byEmail = new Map<string, { count: number; units: number; lastOrderId: string }>();
  for (const o of recentOrders) {
    const units = o.items.reduce((sum, it) => sum + it.qty, 0);
    const agg = byEmail.get(o.email) ?? { count: 0, units: 0, lastOrderId: o.id };
    agg.count += 1;
    agg.units += units;
    agg.lastOrderId = o.id;
    byEmail.set(o.email, agg);
  }

  const newFlags: { email: string; rule: string; detail: string; severity: string }[] = [];

  for (const [email, agg] of byEmail.entries()) {
    if (agg.count >= VELOCITY_ORDER_THRESHOLD || agg.units >= VELOCITY_UNIT_THRESHOLD) {
      const flagId = await flagOrderForReview(
        agg.lastOrderId,
        email,
        "order_velocity",
        `${agg.count} order(s) / ${agg.units} unit(s) from this email within ${VELOCITY_WINDOW_DAYS * 24}h (thresholds: ${VELOCITY_ORDER_THRESHOLD} orders or ${VELOCITY_UNIT_THRESHOLD} units)`,
        agg.units >= VELOCITY_HIGH_UNIT_THRESHOLD ? "high" : "medium"
      );
      if (flagId) {
        newFlags.push({
          email,
          rule: "order_velocity",
          detail: `${agg.count} order(s) / ${agg.units} unit(s) in ${VELOCITY_WINDOW_DAYS * 24}h`,
          severity: agg.units >= VELOCITY_HIGH_UNIT_THRESHOLD ? "high" : "medium",
        });
      }
    }
  }

  // Rule 2: shipping / billing address mismatch over the last 30 days.
  const mismatchCandidates = await db.order.findMany({
    where: { billingAddress: { not: null }, createdAt: { gte: daysAgo(30) } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  for (const o of mismatchCandidates) {
    if (!o.billingAddress) continue;
    if (normalizeAddress(o.shippingAddress) !== normalizeAddress(o.billingAddress)) {
      const flagId = await flagOrderForReview(
        o.id,
        o.email,
        "address_mismatch",
        `Shipping ("${o.shippingAddress}") and billing ("${o.billingAddress}") addresses differ`,
        "medium"
      );
      if (flagId) {
        newFlags.push({
          email: o.email,
          rule: "address_mismatch",
          detail: "Shipping and billing addresses differ",
          severity: "medium",
        });
      }
    }
  }

  const openCases = await db.fraudFlag.count({ where: { status: "open" } });

  return {
    summary: `${newFlags.length} new flag(s) - ${openCases} open case(s) in the review queue`,
    scannedOrders: recentOrders.length,
    thresholds: {
      velocityWindowDays: VELOCITY_WINDOW_DAYS,
      velocityOrderThreshold: VELOCITY_ORDER_THRESHOLD,
      velocityUnitThreshold: VELOCITY_UNIT_THRESHOLD,
    },
    newFlags,
    openCases,
  };
}
