import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { errorResponse, badRequest } from "@/lib/api-helpers";
import { AGENTS, isValidAgent, runAgent } from "@/lib/agents";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** GET /api/agent/run - agent registry metadata. */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ agents: AGENTS });
}

/**
 * POST /api/agent/run { agent: "pricing-agent" | ... }
 * Dispatches a deterministic agent, then logs an AgentRun row with the full
 * JSON output. No external AI calls, no API keys.
 */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => ({}))) as { agent?: string; params?: unknown };
    const agent = body.agent?.trim() ?? "";
    if (!isValidAgent(agent)) {
      throw badRequest(
        `Unknown agent "${agent}". Available: ${AGENTS.map((a) => a.key).join(", ")}`
      );
    }

    const startedAt = Date.now();
    const output = await runAgent(agent);
    const run = await db.agentRun.create({
      data: {
        agent,
        input: JSON.stringify(body.params ?? {}),
        output: JSON.stringify(output),
      },
    });

    return NextResponse.json({
      run: {
        id: run.id,
        agent: run.agent,
        input: run.input,
        output: run.output,
        createdAt: run.createdAt.toISOString(),
        durationMs: Date.now() - startedAt,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
