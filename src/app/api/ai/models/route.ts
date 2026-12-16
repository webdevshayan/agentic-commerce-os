/**
 * GET /api/ai/models — the gateway's free chat-model catalog for the BYOK
 * model selector. Operator surface: admin-gated like every other non-
 * allowlisted /api/* route (per-route wall over the middleware perimeter,
 * issue #7 remediation). "No key required" refers to the BYOK LLM key - the
 * admin token is still required to reach this route at all.
 */

import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin-auth";
import { fetchFreeModels } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const models = await fetchFreeModels();

    return NextResponse.json({ models, default: "openrouter/free" });
  } catch {
    return NextResponse.json({ error: "provider_unavailable" }, { status: 502 });
  }
}
