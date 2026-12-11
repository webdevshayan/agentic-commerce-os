import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/api-helpers";
import { reorderPointFor, startOfToday, unitsByProductSince } from "@/lib/agents/shared";
import type { AdminOverviewDTO, OrderStatus } from "@/lib/types";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

function revenueSince(since: Date) {
  return db.order.aggregate({
    _sum: { totalCents: true },
    _count: true,
    where: { createdAt: { gte: since }, status: { not: "CANCELLED" } },
  });
}

/** GET /api/admin/overview - internal KPIs, low-stock alerts and agent feed. */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const now = new Date();
    const [today, week, month, allTime, byStatusRows, products, units, openTasks, openFlags, runs, recentOrders] =
      await Promise.all([
        revenueSince(startOfToday()),
        revenueSince(new Date(now.getTime() - 7 * DAY_MS)),
        revenueSince(new Date(now.getTime() - 30 * DAY_MS)),
        revenueSince(new Date(0)),
        db.order.groupBy({ by: ["status"], _count: true }),
        db.product.findMany({ where: { active: true } }),
        unitsByProductSince(14),
        db.restockTask.count({ where: { status: "open" } }),
        db.fraudFlag.count({ where: { status: "open" } }),
        db.agentRun.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
        db.order.findMany({
          orderBy: { createdAt: "desc" },
          take: 6,
          include: { customer: { select: { name: true } }, _count: { select: { items: true } } },
        }),
      ]);

    const byStatus: Record<string, number> = {};
    for (const row of byStatusRows) {
      byStatus[row.status] = row._count;
    }

    const lowStock = products
      .map((p) => {
        const units14d = units.get(p.id) ?? 0;
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          stock: p.stock,
          units14d,
          leadTimeDays: p.leadTimeDays,
          reorderPoint: reorderPointFor(p, units14d),
        };
      })
      .filter((p) => p.stock <= p.reorderPoint)
      .sort((a, b) => a.stock - b.stock);

    const overview: AdminOverviewDTO = {
      revenue: {
        todayCents: today._sum.totalCents ?? 0,
        weekCents: week._sum.totalCents ?? 0,
        monthCents: month._sum.totalCents ?? 0,
        ordersToday: today._count,
        ordersTotal: allTime._count,
      },
      byStatus,
      lowStock,
      openRestockTasks: openTasks,
      openFraudFlags: openFlags,
      latestRuns: runs.map((r) => ({
        id: r.id,
        agent: r.agent,
        input: r.input,
        output: r.output,
        createdAt: r.createdAt.toISOString(),
      })),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        code: o.code,
        email: o.email,
        status: o.status as OrderStatus,
        shippingName: o.shippingName,
        customerName: o.customer.name,
        totalCents: o.totalCents,
        itemCount: o._count.items,
        createdAt: o.createdAt.toISOString(),
      })),
    };

    return NextResponse.json(overview);
  } catch (err) {
    return errorResponse(err);
  }
}
