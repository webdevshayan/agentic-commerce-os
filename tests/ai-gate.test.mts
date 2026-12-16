/**
 * Security suite, part 4: the AI gateway routes (issue #7 remaining surface).
 *
 * The AI wave added two operator routes under /api/ai/* that bypassed the
 * repo's own defense-in-depth contract (api-allowlist.ts: "Anything under
 * /api/* not listed here is gated by src/middleware.ts plus the per-route
 * requireAdmin checks - the middleware is the perimeter, the routes are the
 * wall"). The middleware perimeter covers them, but neither route carried the
 * per-route wall, so a narrowed matcher or a broadened allowlist would leave
 * the agent-dispatch + LLM-brief surface reachable without the admin token.
 *
 * Every /api/ai/* route module must therefore, like every /api/admin/* route:
 *   - answer 503 (deny-by-default) when ADMIN_TOKEN is unset;
 *   - answer 401 with the ADMIN-GATE body on a wrong token (not a handler
 *     error - the gate answers before the handler runs);
 *   - let the handler run with the correct token (its own business errors
 *     like byok_key_required / unknown_agent are expected AFTER the gate).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { initTestDb, setAdminTokenEnv, TEST_TOKEN, WRONG_TOKEN, req } from "./security-helpers.mts";

initTestDb();
setAdminTokenEnv(TEST_TOKEN);

const aiModels = await import("@/app/api/ai/models/route");
const aiAssist = await import("@/app/api/ai/assist/route");

const ADMIN_401_BODY = "admin API requires a valid admin token";

test("scenario A: ADMIN_TOKEN unset - every AI route answers 503 (deny-by-default)", async () => {
  setAdminTokenEnv(undefined);
  try {
    const modelsRes = await aiModels.GET();
    assert.equal(modelsRes.status, 503, `/api/ai/models GET must be 503 without ADMIN_TOKEN, got ${modelsRes.status}`);

    const assistRes = await aiAssist.POST(req("http://x/api/ai/assist", { method: "POST", body: {} }));
    assert.equal(assistRes.status, 503, `/api/ai/assist POST must be 503 without ADMIN_TOKEN, got ${assistRes.status}`);
  } finally {
    setAdminTokenEnv(TEST_TOKEN);
  }
});

test("scenario B: wrong token - every AI route answers 401 with the admin-gate body", async () => {
  const modelsRes = await aiModels.GET(req("http://x/api/ai/models", { token: WRONG_TOKEN }));
  assert.equal(modelsRes.status, 401, `/api/ai/models GET must be 401 with a wrong token, got ${modelsRes.status}`);
  assert.equal(((await modelsRes.json()) as { error: string }).error, ADMIN_401_BODY);

  const assistRes = await aiAssist.POST(req("http://x/api/ai/assist", { method: "POST", token: WRONG_TOKEN, body: {} }));
  assert.equal(assistRes.status, 401, `/api/ai/assist POST must be 401 with a wrong token, got ${assistRes.status}`);
  assert.equal(((await assistRes.json()) as { error: string }).error, ADMIN_401_BODY);
});

test("scenario C: valid token - the handlers run (their own business errors follow, never the gate)", async () => {
  const modelsRes = await aiModels.GET(req("http://x/api/ai/models", { token: TEST_TOKEN }));
  assert.ok(
    modelsRes.status === 200 || modelsRes.status === 502,
    `/api/ai/models GET with a valid token must reach the handler (200 or 502 provider-offline), got ${modelsRes.status}`,
  );

  const assistRes = await aiAssist.POST(req("http://x/api/ai/assist", { method: "POST", token: TEST_TOKEN, body: {} }));
  assert.equal(assistRes.status, 401, "assist with a valid admin token but no BYOK key must hit the BYOK check");
  assert.equal(((await assistRes.json()) as { error: string }).error, "byok_key_required");
});

test("scenario D: valid token, valid BYOK key, unknown agent - gate passes, handler validates (422)", async () => {
  const request = new Request("http://x/api/ai/assist", {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-token": TEST_TOKEN, "x-llm-api-key": "sk-test" },
    body: JSON.stringify({ agent: "not-a-real-agent" }),
  });
  const assistRes = await aiAssist.POST(request);
  assert.equal(assistRes.status, 422, "unknown agent must be 422 after the gate");
  assert.equal(((await assistRes.json()) as { error: string }).error, "unknown_agent");
});
