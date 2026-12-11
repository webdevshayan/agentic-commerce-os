import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/api-helpers";
import type { CustomerRowDTO } from "@/lib/types";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** GET /api/admin/customers - customers with order counts and lifetime value. */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const customers = await db.customer.findMany({
      orderBy: { name: "asc" },
      include: {
        orders: { select: { status: true, totalCents: true, createdAt: true } },
      },
    });

    const rows: CustomerRowDTO[] = customers
      .map((c) => {
        const active = c.orders.filter((o) => o.status !== "CANCELLED");
        return {
          id: c.id,
          name: c.name,
          email: c.email,
          orderCount: c.orders.length,
          cancelledCount: c.orders.length - active.length,
          ltvCents: active.reduce((sum, o) => sum + o.totalCents, 0),
          lastOrderAt:
            c.orders.length > 0
              ? c.orders
                  .map((o) => o.createdAt)
                  .sort((a, b) => b.getTime() - a.getTime())[0]
                  .toISOString()
              : null,
        };
      })
      .sort((a, b) => b.ltvCents - a.ltvCents);

    return NextResponse.json({ customers: rows });
  } catch (err) {
    return errorResponse(err);
  }
}
