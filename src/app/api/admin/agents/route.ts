import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/api-helpers";
import { AGENTS } from "@/lib/agents";
import { requireAdmin } from "@/lib/admin-auth";
import type {
  AdminAgentsData,
  AgentRunDTO,
  FraudFlagDTO,
  RestockTaskDTO,
  SupportMessageDTO,
} from "@/lib/types";

export const dynamic = "force-dynamic";

/** GET /api/admin/agents - agent registry, run log, tasks, flags and inbox. */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const [runs, tasks, flags, messages] = await Promise.all([
      db.agentRun.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      db.restockTask.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { product: { select: { name: true, slug: true } } },
      }),
      db.fraudFlag.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { order: { select: { code: true } } },
      }),
      db.supportMessage.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    ]);

    const data: AdminAgentsData = {
      agents: AGENTS,
      runs: runs.map<AgentRunDTO>((r) => ({
        id: r.id,
        agent: r.agent,
        input: r.input,
        output: r.output,
        createdAt: r.createdAt.toISOString(),
      })),
      restockTasks: tasks.map<RestockTaskDTO>((t) => ({
        id: t.id,
        productId: t.productId,
        productName: t.product.name,
        productSlug: t.product.slug,
        qty: t.qty,
        status: t.status,
        reason: t.reason,
        createdAt: t.createdAt.toISOString(),
      })),
      fraudFlags: flags.map<FraudFlagDTO>((f) => ({
        id: f.id,
        orderId: f.orderId,
        orderCode: f.order?.code ?? null,
        email: f.email,
        rule: f.rule,
        detail: f.detail,
        severity: f.severity,
        status: f.status,
        createdAt: f.createdAt.toISOString(),
      })),
      supportMessages: messages.map<SupportMessageDTO>((m) => ({
        id: m.id,
        customerEmail: m.customerEmail,
        subject: m.subject,
        body: m.body,
        priority: m.priority,
        queue: m.queue,
        createdAt: m.createdAt.toISOString(),
      })),
    };

    return NextResponse.json(data);
  } catch (err) {
    return errorResponse(err);
  }
}
