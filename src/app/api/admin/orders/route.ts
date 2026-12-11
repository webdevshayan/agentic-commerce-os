import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/api-helpers";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/transitions";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** GET /api/admin/orders?status=... - recent orders with transition info. */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const statusParam = new URL(req.url).searchParams.get("status")?.trim() ?? "";
    const where =
      statusParam && ORDER_STATUSES.includes(statusParam as OrderStatus)
        ? { status: statusParam }
        : {};

    const orders = await db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        customer: { select: { name: true } },
        _count: { select: { items: true } },
      },
    });

    return NextResponse.json({
      orders: orders.map((o) => ({
        id: o.id,
        code: o.code,
        email: o.email,
        customerName: o.customer.name,
        status: o.status as OrderStatus,
        totalCents: o.totalCents,
        itemCount: o._count.items,
        createdAt: o.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
