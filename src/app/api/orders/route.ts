import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  badRequest,
  conflict,
  errorResponse,
  isUniqueViolation,
  newOrderCode,
} from "@/lib/api-helpers";
import {
  checkOrderFraudSignals,
  syncRestockForProducts,
} from "@/lib/agents/automation";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** GET /api/orders?email=... - customer order lookup (no auth, email match). */
export async function GET(req: NextRequest) {
  try {
    const email = new URL(req.url).searchParams.get("email")?.trim().toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      throw badRequest("A valid email query parameter is required");
    }
    const orders = await db.order.findMany({
      where: { email },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        code: true,
        email: true,
        status: true,
        shippingName: true,
        totalCents: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    });
    return NextResponse.json({
      orders: orders.map((o) => ({
        id: o.id,
        code: o.code,
        email: o.email,
        status: o.status,
        shippingName: o.shippingName,
        totalCents: o.totalCents,
        itemCount: o._count.items,
        createdAt: o.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/orders - place an order from the storefront cart. */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as {
      email?: string;
      name?: string;
      shippingAddress?: string;
      billingAddress?: string;
      items?: { productId?: string; qty?: number }[];
    } | null;

    if (!body) throw badRequest("Invalid JSON body");

    const email = body.email?.trim().toLowerCase() ?? "";
    const name = body.name?.trim() ?? "";
    const shippingAddress = body.shippingAddress?.trim() ?? "";
    const billingAddress = body.billingAddress?.trim() || null;

    if (!EMAIL_RE.test(email)) throw badRequest("A valid email is required");
    if (!name) throw badRequest("Name is required");
    if (!shippingAddress) throw badRequest("Shipping address is required");

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .map((i) => ({ productId: String(i.productId ?? ""), qty: Math.floor(Number(i.qty ?? 0)) }))
      .filter((i) => i.productId && Number.isFinite(i.qty))
      .map((i) => ({ ...i, qty: Math.max(1, Math.min(i.qty, 99)) }));
    if (items.length === 0) throw badRequest("The order must contain at least one item");

    const order = await db.$transaction(async (tx) => {
      const ids = items.map((i) => i.productId);
      const products = await tx.product.findMany({
        where: { id: { in: ids }, active: true },
      });

      for (const item of items) {
        const product = products.find((p) => p.id === item.productId);
        if (!product) throw badRequest("One of the items is no longer available");
        if (product.stock < item.qty) {
          throw conflict(
            product.stock === 0
              ? `${product.name} is out of stock`
              : `Only ${product.stock} left of ${product.name}`
          );
        }
      }

      const totalCents = items.reduce((sum, item) => {
        const product = products.find((p) => p.id === item.productId)!;
        return sum + product.priceCents * item.qty;
      }, 0);

      const customer = await tx.customer.upsert({
        where: { email },
        update: { name },
        create: { email, name },
      });

      let created = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          created = await tx.order.create({
            data: {
              code: newOrderCode(),
              customerId: customer.id,
              email,
              status: "PLACED",
              shippingName: name,
              shippingAddress,
              billingAddress,
              totalCents,
              events: {
                create: {
                  status: "PLACED",
                  note: "Order placed from storefront",
                },
              },
            },
          });
          break;
        } catch (err) {
          if (!isUniqueViolation(err)) throw err;
        }
      }
      if (!created) throw conflict("Could not allocate an order code, please retry");

      for (const item of items) {
        await tx.orderItem.create({
          data: {
            orderId: created.id,
            productId: item.productId,
            qty: item.qty,
            unitPriceCents: products.find((p) => p.id === item.productId)!.priceCents,
          },
        });
        const updated = await tx.product.updateMany({
          where: { id: item.productId, stock: { gte: item.qty } },
          data: { stock: { decrement: item.qty } },
        });
        if (updated.count === 0) {
          throw conflict(`Stock changed while placing the order (${item.productId})`);
        }
      }

      return created;
    });

    // Automation hooks: velocity/mismatch fraud signals + restock tasks.
    const fraudRules = await checkOrderFraudSignals(order.id);
    await syncRestockForProducts(items.map((i) => i.productId));

    return NextResponse.json(
      {
        order: {
          id: order.id,
          code: order.code,
          status: order.status,
          totalCents: order.totalCents,
        },
        fraudFlagged: fraudRules.length > 0,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
