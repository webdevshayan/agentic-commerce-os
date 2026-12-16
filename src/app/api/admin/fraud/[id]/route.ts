import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { badRequest, errorResponse, notFound } from "@/lib/api-helpers";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/**
 * Admin actions on a fraud flag (issue #2). Each action is a verdict on the
 * case: confirm marks the fraud as real, dismiss marks it a false positive,
 * reopen sends a resolved case back to the queue. Both verdicts resolve the
 * flag to "reviewed"; the verdict itself lives in the immutable
 * FraudFlagAction audit row written in the same transaction as the update.
 */
const ACTION_TO_STATUS: Record<string, string> = {
  confirm: "reviewed",
  dismiss: "reviewed",
  reopen: "open",
};

const LEGACY_STATUS = ["open", "reviewed"];
const NOTE_MAX = 500;

/** PATCH /api/admin/fraud/[id] - act on a fraud flag with a full audit trail. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as {
      action?: string;
      status?: string;
      note?: string;
    } | null;

    const action = body?.action?.trim() ?? "";
    const legacyStatus = body?.status?.trim() ?? "";

    if (action && legacyStatus) {
      throw badRequest("Provide either action or status, not both");
    }
    if (!action && !legacyStatus) {
      throw badRequest('An "action" (confirm | dismiss | reopen) or a "status" is required');
    }

    let actionName: string;
    let toStatus: string;
    if (action) {
      if (!(action in ACTION_TO_STATUS)) {
        throw badRequest(`Action must be one of: ${Object.keys(ACTION_TO_STATUS).join(", ")}`);
      }
      actionName = action;
      toStatus = ACTION_TO_STATUS[action];
    } else {
      // Legacy field kept for existing clients; audited as status_change.
      if (!LEGACY_STATUS.includes(legacyStatus)) {
        throw badRequest('Status must be "open" or "reviewed"');
      }
      actionName = "status_change";
      toStatus = legacyStatus;
    }

    let note: string | null = null;
    if (body?.note !== undefined && body.note !== null) {
      const trimmed = String(body.note).trim();
      if (trimmed.length > NOTE_MAX) {
        throw badRequest(`Note must be at most ${NOTE_MAX} characters`);
      }
      note = trimmed || null;
    }

    const updated = await db.$transaction(async (tx) => {
      const flag = await tx.fraudFlag.findUnique({ where: { id } });
      if (!flag) throw notFound("Fraud flag not found");

      const row = await tx.fraudFlag.update({
        where: { id },
        data: { status: toStatus, resolvedAt: toStatus === "reviewed" ? new Date() : null },
        include: { order: { select: { code: true } } },
      });

      const auditRow = await tx.fraudFlagAction.create({
        data: {
          flagId: flag.id,
          action: actionName,
          fromStatus: flag.status,
          toStatus,
          note,
        },
      });

      return { row, auditRow };
    });

    return NextResponse.json({
      flag: {
        id: updated.row.id,
        orderId: updated.row.orderId,
        orderCode: updated.row.order?.code ?? null,
        email: updated.row.email,
        rule: updated.row.rule,
        detail: updated.row.detail,
        severity: updated.row.severity,
        status: updated.row.status,
        createdAt: updated.row.createdAt.toISOString(),
      },
      action: {
        id: updated.auditRow.id,
        action: updated.auditRow.action,
        fromStatus: updated.auditRow.fromStatus,
        toStatus: updated.auditRow.toStatus,
        note: updated.auditRow.note,
        createdAt: updated.auditRow.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
