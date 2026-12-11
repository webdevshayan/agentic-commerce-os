import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { errorResponse, badRequest } from "@/lib/api-helpers";
import { AGENTS, isValidAgent, runAgent } from "@/lib/agents";
import { requireAdmin } from "@/lib/admin-auth";
import { createRateLimiter, envInt } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// The burst limiter wraps auth the city-market way (limiter first, so token
// guessing and anonymous abuse are throttled). In-memory, per process; the
// durable cross-process bound is the AgentRun hourly cap below.
const agentRunStore = new Map<string, { count: number; windowStart: number }>();

const HOUR_MS = 60 * 60 * 1000;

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
 *
 * Layered bounds (issue #7 remediation 2):
 *  1. burst limiter over the POST surface (AGENT_RUN_* window envs below),
 *  2. admin token (requireAdmin),
 *  3. durable hourly cap on AgentRun rows (DB-backed, holds across processes).
 */
export async function POST(req: NextRequest) {
  const limiter = createRateLimiter({
    max: envInt("AGENT_RUN_MAX_PER_WINDOW", 10),
    windowMs: envInt("AGENT_RUN_WINDOW_MS", 60_000),
    store: agentRunStore,
  });
  const burst = limiter.check("agent-run:post");
  if (!burst.allowed) {
    return NextResponse.json(
      { error: "agent dispatch rate limit exceeded for this window; slow down" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(burst.retryAfterMs / 1000)) } },
    );
  }

  const denied = requireAdmin(req);
  if (denied) return denied;

  const hourlyCap = envInt("AGENT_RUN_MAX_PER_HOUR", 120);
  const recentRuns = await db.agentRun.count({
    where: { createdAt: { gte: new Date(Date.now() - HOUR_MS) } },
  });
  if (recentRuns >= hourlyCap) {
    return NextResponse.json(
      {
        error: `agent dispatch paused: hourly AgentRun cap reached (${recentRuns}/${hourlyCap} in the last hour); it resets on its own`,
      },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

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
