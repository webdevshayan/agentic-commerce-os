import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { badRequest, errorResponse, notFound } from "@/lib/api-helpers";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** PATCH /api/admin/fraud/[id] - mark a fraud flag as reviewed (or reopen it). */
export async function PATCH(req: NextRequest,
  { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { status?: string } | null;
    const status = body?.status?.trim() ?? "";
    if (!["open", "reviewed"].includes(status)) {
      throw badRequest('Status must be "open" or "reviewed"');
    }

    const flag = await db.fraudFlag.findUnique({ where: { id } });
    if (!flag) throw notFound("Fraud flag not found");

    const updated = await db.fraudFlag.update({
      where: { id },
      data: { status, resolvedAt: status === "reviewed" ? new Date() : null },
      include: { order: { select: { code: true } } },
    });

    return NextResponse.json({
      flag: {
        id: updated.id,
        orderId: updated.orderId,
        orderCode: updated.order?.code ?? null,
        email: updated.email,
        rule: updated.rule,
        detail: updated.detail,
        severity: updated.severity,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
