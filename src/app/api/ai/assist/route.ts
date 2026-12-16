/**
 * POST /api/ai/assist — the AI-brief layer over the deterministic agents.
 *
 * Flow: run the requested agent against live data (the same deterministic
 * run the admin console shows), then hand its grounded output to the caller's
 * free-model choice for a natural-language operator brief. The LLM narrates
 * the numbers — it never invents them; the prompt carries only the agent's
 * real output and instructs the model to stay inside it.
 *
 * BYOK: the caller's key rides the X-LLM-API-Key header, in memory only.
 * Free-only: the model is validated against the gateway's zero-cost catalog
 * before the call; empty pick = the free auto-router default.
 */

import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin-auth";
import { AGENTS, isValidAgent, runAgent } from "@/lib/agents";
import { AiError, assertFreeModel, resolveModel, runCompletion } from "@/lib/ai";

export const dynamic = "force-dynamic";

const MAX_DATA_JSON = 6000; // chars of agent JSON handed to the prompt

interface AssistBody {
  agent?: string;
  model?: string;
}

export async function POST(request: Request) {
  // Admin gate first (issue #7 remaining surface): this route runs internal
  // agents against live operational data, so it is an operator surface - the
  // per-route wall over the middleware perimeter, before any BYOK handling.
  const denied = requireAdmin(request);
  if (denied) return denied;

  const apiKey = request.headers.get("x-llm-api-key")?.trim() ?? "";
  if (apiKey === "") {
    return NextResponse.json({ error: "byok_key_required" }, { status: 401 });
  }

  let body: AssistBody;
  try {
    body = (await request.json()) as AssistBody;
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 422 });
  }

  const agent = body.agent?.trim() ?? "";
  if (agent === "" || !isValidAgent(agent)) {
    return NextResponse.json(
      { error: "unknown_agent", valid: AGENTS.map((a) => a.key) },
      { status: 422 },
    );
  }

  const model = resolveModel(body.model);
  try {
    await assertFreeModel(model);
  } catch (error) {
    if (error instanceof AiError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }

  // The grounded context: the deterministic agent run over live data.
  let result: Record<string, unknown>;
  try {
    result = await runAgent(agent);
  } catch {
    return NextResponse.json({ error: "agent_failed" }, { status: 502 });
  }

  const summary = typeof result.summary === "string" ? result.summary : "Completed";
  const dataJson = JSON.stringify(result, null, 1).slice(0, MAX_DATA_JSON);
  const system =
    "You are the AI assistant inside a commerce operations app. You receive " +
    "the deterministic output of an operations agent (real numbers from the " +
    "store's own database: pricing, restock, support triage, recommendations " +
    "or fraud watch). Write a short, plain-language brief for the operator: " +
    "what the data says, the 2-3 actions that matter, and any risk to watch. " +
    "Never invent numbers — use only what you are given. Keep it under 180 " +
    "words. Start with one headline line.";
  const user = `Agent: ${agent}\nSummary: ${summary}\nData (JSON):\n${dataJson}`;

  try {
    const brief = await runCompletion({ apiKey, model, system, user });

    return NextResponse.json({ agent, model, summary, brief });
  } catch (error) {
    if (error instanceof AiError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }
}
