import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { badRequest, conflict, errorResponse, notFound } from "@/lib/api-helpers";
import { slugify, uniqueProductSlug as uniqueSlug } from "@/lib/slug";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** PATCH /api/admin/products/[id] - update product fields. */
export async function PATCH(req: NextRequest,
  { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as {
      name?: string;
      description?: string | null;
      categoryId?: string;
      priceCents?: number;
      costCents?: number;
      stock?: number;
      leadTimeDays?: number;
      active?: boolean;
    } | null;
    if (!body) throw badRequest("Invalid JSON body");

    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) throw notFound("Product not found");

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) throw badRequest("Product name cannot be empty");
      data.name = name;
      data.slug = await uniqueSlug(slugify(name), id);
    }
    if (body.description !== undefined) {
      data.description = body.description?.trim() || null;
    }
    if (body.categoryId !== undefined) {
      const category = await db.category.findUnique({ where: { id: body.categoryId } });
      if (!category) throw badRequest("Unknown category");
      data.categoryId = category.id;
    }
    if (body.priceCents !== undefined) {
      const v = Math.round(Number(body.priceCents));
      if (!Number.isFinite(v) || v <= 0) throw badRequest("Price must be a positive number");
      data.priceCents = v;
    }
    if (body.costCents !== undefined) {
      const v = Math.round(Number(body.costCents));
      if (!Number.isFinite(v) || v < 0) throw badRequest("Cost must be zero or positive");
      data.costCents = v;
    }
    if (body.stock !== undefined) {
      const v = Math.floor(Number(body.stock));
      if (!Number.isFinite(v) || v < 0) throw badRequest("Stock must be zero or positive");
      data.stock = v;
    }
    if (body.leadTimeDays !== undefined) {
      const v = Math.floor(Number(body.leadTimeDays));
      if (!Number.isFinite(v) || v < 1) throw badRequest("Lead time must be at least 1 day");
      data.leadTimeDays = v;
    }
    if (body.active !== undefined) {
      data.active = Boolean(body.active);
    }

    const product = await db.product.update({
      where: { id },
      data,
      include: { category: true },
    });
    return NextResponse.json({ product });
  } catch (err) {
    return errorResponse(err);
  }
}

/** DELETE /api/admin/products/[id] - hard delete unless the product has order history. */
export async function DELETE(req: NextRequest,
  { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) throw notFound("Product not found");

    const orderItemCount = await db.orderItem.count({ where: { productId: id } });
    if (orderItemCount > 0) {
      throw conflict(
        "This product has order history and cannot be deleted - deactivate it instead"
      );
    }

    await db.restockTask.deleteMany({ where: { productId: id } });
    await db.product.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
