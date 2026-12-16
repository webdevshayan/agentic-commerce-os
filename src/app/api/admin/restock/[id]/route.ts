import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { badRequest, errorResponse, notFound } from "@/lib/api-helpers";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const ALLOWED = ["open", "ordered", "done"];

/** PATCH /api/admin/restock/[id] - advance a restock task through its lifecycle. */
export async function PATCH(req: NextRequest,
  { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { status?: string } | null;
    const status = body?.status?.trim() ?? "";
    if (!ALLOWED.includes(status)) {
      throw badRequest(`Status must be one of: ${ALLOWED.join(", ")}`);
    }

    const task = await db.restockTask.findUnique({ where: { id } });
    if (!task) throw notFound("Restock task not found");

    const updated = await db.restockTask.update({
      where: { id },
      data: {
        status,
        resolvedAt: status === "done" ? new Date() : null,
      },
      include: { product: { select: { name: true, slug: true } } },
    });

    return NextResponse.json({
      task: {
        id: updated.id,
        productId: updated.productId,
        productName: updated.product.name,
        productSlug: updated.product.slug,
        qty: updated.qty,
        status: updated.status,
        reason: updated.reason,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
