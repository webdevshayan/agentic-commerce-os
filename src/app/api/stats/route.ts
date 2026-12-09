import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/api-helpers";
import type { BestSellerDTO, DailyPointDTO, StatsDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * GET /api/stats - PUBLIC dashboard aggregates computed live from the
 * database. Nothing is hardcoded; every number derives from real rows.
 */
export async function GET() {
  try {
    const now = new Date();
    const since30 = new Date(now.getTime() - 30 * DAY_MS);

    const [
      ordersTotal,
      ordersCancelled,
      revenueAgg,
      unitsAgg,
      catalogSize,
      customerCount,
      itemRows,
      bestRows,
      recentOrders,
    ] = await Promise.all([
      db.order.count(),
      db.order.count({ where: { status: "CANCELLED" } }),
      db.order.aggregate({
        _sum: { totalCents: true },
        where: { status: { not: "CANCELLED" } },
      }),
      db.orderItem.aggregate({
        _sum: { qty: true },
        where: { order: { status: { not: "CANCELLED" } } },
      }),
      db.product.count({ where: { active: true } }),
      db.customer.count(),
      db.orderItem.findMany({
        where: { order: { status: { not: "CANCELLED" } } },
        select: { productId: true, qty: true, unitPriceCents: true },
      }),
      db.orderItem.groupBy({
        by: ["productId"],
        _sum: { qty: true },
        where: { order: { status: { not: "CANCELLED" } } },
      }),
      db.order.findMany({
        where: { createdAt: { gte: since30 } },
        select: { createdAt: true, status: true, totalCents: true },
      }),
    ]);

    const totals: StatsDTO["totals"] = {
      orders: ordersTotal,
      cancelledOrders: ordersCancelled,
      revenueCents: revenueAgg._sum.totalCents ?? 0,
      unitsSold: unitsAgg._sum.qty ?? 0,
      catalogSize,
      customerCount,
    };

    // Best sellers: aggregate line items per product.
    const perProduct = new Map<string, { units: number; revenueCents: number }>();
    for (const row of itemRows) {
      const agg = perProduct.get(row.productId) ?? { units: 0, revenueCents: 0 };
      agg.units += row.qty;
      agg.revenueCents += row.qty * row.unitPriceCents;
      perProduct.set(row.productId, agg);
    }
    const topProductIds = Array.from(perProduct.entries())
      .sort((a, b) => b[1].units - a[1].units)
      .slice(0, 8);

    const topProducts = await db.product.findMany({
      where: { id: { in: topProductIds.map(([id]) => id) } },
      select: { id: true, name: true, slug: true },
    });
    const productById = new Map(topProducts.map((p) => [p.id, p]));

    const bestSellers: BestSellerDTO[] = topProductIds
      .filter(([id]) => productById.has(id))
      .map(([id, agg]) => ({
        productId: id,
        name: productById.get(id)!.name,
        slug: productById.get(id)!.slug,
        units: agg.units,
        revenueCents: agg.revenueCents,
      }));

    // Orders per day for the last 30 days.
    const buckets = new Map<string, { orders: number; revenueCents: number }>();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * DAY_MS);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, { orders: 0, revenueCents: 0 });
    }
    for (const o of recentOrders) {
      const key = o.createdAt.toISOString().slice(0, 10);
      const bucket = buckets.get(key);
      if (!bucket) continue;
      bucket.orders += 1;
      if (o.status !== "CANCELLED") bucket.revenueCents += o.totalCents;
    }
    const daily: DailyPointDTO[] = Array.from(buckets.entries()).map(([date, v]) => ({
      date,
      label: new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      orders: v.orders,
      revenueCents: v.revenueCents,
    }));

    return NextResponse.json({ totals, bestSellers, daily, generatedAt: now.toISOString() });
  } catch (err) {
    return errorResponse(err);
  }
}
