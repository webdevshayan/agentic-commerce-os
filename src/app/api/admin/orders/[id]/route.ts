import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, errorResponse, notFound } from "@/lib/api-helpers";
import { canTransition, nextTransitions, TRANSITION_NOTES, type OrderStatus } from "@/lib/transitions";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

async function orderDetail(id: string) {
  const order = await db.order.findUnique({
    where: { id },
    include: {
      items: {
        include: { product: { select: { name: true, slug: true } } },
        orderBy: { id: "asc" },
      },
      events: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) throw notFound("Order not found");
  return {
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
  };
}

/** GET /api/admin/orders/[id] - full order detail for the internal dashboard. */
export async function GET(req: Request,
  { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    return NextResponse.json({ order: await orderDetail(id) });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * PATCH /api/admin/orders/[id] { status } - stock-aware status transitions.
 * placed -> paid -> shipped -> delivered; placed/paid can be cancelled, which
 * returns the reserved stock to inventory. Invalid jumps are rejected.
 */
export async function PATCH(req: Request,
  { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { status?: string } | null;
    const target = body?.status?.trim() ?? "";
    if (!target) throw badRequest("A target status is required");

    const order = await db.order.findUnique({ where: { id } });
    if (!order) throw notFound("Order not found");

    if (order.status === target) throw badRequest(`Order is already ${target}`);
    if (!canTransition(order.status, target)) {
      throw badRequest(
        `Cannot move an order from ${order.status} to ${target}. Allowed: ${
          nextTransitions(order.status).join(", ") || "none (terminal status)"
        }`
      );
    }

    if (target === "CANCELLED") {
      await db.$transaction(async (tx) => {
        const items = await tx.orderItem.findMany({ where: { orderId: id } });
        for (const item of items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.qty } },
          });
        }
        await tx.order.update({
          where: { id },
          data: { status: "CANCELLED", updatedAt: new Date() },
        });
        await tx.orderEvent.create({
          data: {
            orderId: id,
            status: "CANCELLED",
            note: "Cancelled by staff - stock returned to inventory",
          },
        });
      });
    } else {
      await db.$transaction(async (tx) => {
        await tx.order.update({
          where: { id },
          data: { status: target, updatedAt: new Date() },
        });
        await tx.orderEvent.create({
          data: { orderId: id, status: target, note: TRANSITION_NOTES[target as OrderStatus] },
        });
      });
    }

    return NextResponse.json({ order: await orderDetail(id) });
  } catch (err) {
    return errorResponse(err);
  }
}
