import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  badRequest,
  checkoutIdempotencyKey,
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
      .map((i) => ({ productId: String(i.productId ?? ""), qty: Number(i.qty) }))
      .filter((i) => i.productId);
    if (items.length === 0) throw badRequest("The order must contain at least one item");
    // Issue #2 edge case: never silently rewrite the customer's intent. A
    // quantity of 0, a negative value, a fractional amount, or anything over
    // the per-line limit is a malformed checkout and is rejected outright.
    for (const item of items) {
      if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99) {
        throw badRequest(
          `Each item qty must be an integer between 1 and 99 (got ${JSON.stringify(item.qty)})`
        );
      }
    }

    // Issue #2 edge case: duplicate submits. A client may send an
    // Idempotency-Key; the first checkout stores its exact 201 response and
    // every retry with the same key replays that response instead of
    // creating a second order.
    const idempotencyKey = checkoutIdempotencyKey(req.headers.get("Idempotency-Key"));

    const result = await db.$transaction(async (tx) => {
      // Replay path: if the key already produced an order, return it.
      if (idempotencyKey) {
        const stored = await tx.checkoutIdempotency.findUnique({
          where: { key: idempotencyKey },
        });
        if (stored) {
          return { replayed: true, payload: JSON.parse(stored.responseJson) as Record<string, unknown>, productIds: [] as string[] };
        }
      }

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

      // Fraud signals run inside the transaction (with the tx client) so a
      // rollback also rolls back any flag it created, and so the response
      // payload can be stored once and replayed verbatim.
      const fraudRules = await checkOrderFraudSignals(created.id, tx);
      const payload = {
        order: {
          id: created.id,
          code: created.code,
          status: created.status,
          totalCents: created.totalCents,
        },
        fraudFlagged: fraudRules.length > 0,
      };

      if (idempotencyKey) {
        try {
          await tx.checkoutIdempotency.create({
            data: {
              key: idempotencyKey,
              responseJson: JSON.stringify(payload),
              orderCode: created.code,
            },
          });
        } catch (err) {
          // A concurrent duplicate got the row first: replay its response.
          if (!isUniqueViolation(err)) throw err;
          const stored = await tx.checkoutIdempotency.findUniqueOrThrow({
            where: { key: idempotencyKey },
          });
          return {
            replayed: true,
            payload: JSON.parse(stored.responseJson) as Record<string, unknown>,
            productIds: [],
          };
        }
      }

      return { replayed: false, payload, productIds: items.map((i) => i.productId) };
    });

    // Automation hook (post-commit): restock tasks for touched products.
    // Replays skip it - the original request already ran it.
    if (!result.replayed && result.productIds.length > 0) {
      await syncRestockForProducts(result.productIds);
    }

    return NextResponse.json(result.payload, {
      status: 201,
      headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
