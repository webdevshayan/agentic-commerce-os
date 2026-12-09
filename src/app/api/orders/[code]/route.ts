import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse, notFound } from "@/lib/api-helpers";
import type { OrderStatus } from "@/lib/transitions";

export const dynamic = "force-dynamic";

/** GET /api/orders/[code] - public order tracking by order code. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const order = await db.order.findUnique({
      where: { code: code.trim().toUpperCase() },
      include: {
        items: {
          include: { product: { select: { name: true, slug: true } } },
          orderBy: { id: "asc" },
        },
        events: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!order) throw notFound("No order found with that code");

    return NextResponse.json({
      order: {
        id: order.id,
        code: order.code,
        email: order.email,
        status: order.status as OrderStatus,
        shippingName: order.shippingName,
        shippingAddress: order.shippingAddress,
        billingAddress: order.billingAddress,
        totalCents: order.totalCents,
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
        items: order.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          name: i.product.name,
          slug: i.product.slug,
          qty: i.qty,
          unitPriceCents: i.unitPriceCents,
        })),
        events: order.events.map((e) => ({
          id: e.id,
          status: e.status as OrderStatus,
          note: e.note,
          createdAt: e.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
