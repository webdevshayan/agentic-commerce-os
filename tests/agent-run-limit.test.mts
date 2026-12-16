/**
 * Security suite, part 3: agent dispatcher rate limit + AgentRun hourly cap
 * (issue #7 remediation 2).
 *
 * Layered bounds on POST /api/agent/run:
 *   1. In-memory fixed-window burst limiter (per process), wrapping auth the
 *      city-market way: the limiter runs BEFORE the token check so token
 *      guessing and anonymous abuse are both throttled. Over the limit -> 429
 *      with a Retry-After header.
 *   2. Durable hourly cap: the number of AgentRun rows created in the last
 *      hour is capped (DB-backed, so it holds across processes/restarts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { initTestDb, setAdminTokenEnv, TEST_TOKEN, req } from "./security-helpers.mts";

initTestDb();
setAdminTokenEnv(TEST_TOKEN);

const limiter = await import("@/lib/rate-limit");
const agentRun = await import("@/app/api/agent/run/route");
const { db } = await import("@/lib/db");

test("fixed-window limiter: allows up to max, then denies with retry hint", () => {
  const rl = limiter.createRateLimiter({ max: 3, windowMs: 60_000 });
  let now = 1_000_000;
  for (let i = 0; i < 3; i++) {
    const r = rl.check("bucket-a", now++);
    assert.equal(r.allowed, true, `call ${i + 1} must pass`);
  }
  const denied = rl.check("bucket-a", now);
  assert.equal(denied.allowed, false, "4th call inside the window must be denied");
  assert.ok((denied.retryAfterMs ?? 0) > 0, "denial must carry a Retry-After hint");
});

test("fixed-window limiter: resets when the window elapses (injectable clock)", () => {
  const rl = limiter.createRateLimiter({ max: 2, windowMs: 5_000 });
  let now = 2_000_000;
  assert.equal(rl.check("bucket-b", now++).allowed, true);
  assert.equal(rl.check("bucket-b", now++).allowed, true);
  assert.equal(rl.check("bucket-b", now).allowed, false);
  now += 5_001; // window fully elapsed
  const r = rl.check("bucket-b", now);
  assert.equal(r.allowed, true, "the next window must be fresh");
});

test("fixed-window limiter: buckets are independent", () => {
  const rl = limiter.createRateLimiter({ max: 1, windowMs: 60_000 });
  const now = 3_000_000;
  assert.equal(rl.check("bucket-c", now).allowed, true);
  assert.equal(rl.check("bucket-d", now).allowed, true, "a full bucket must not drain a different one");
});

test("agent/run POST: burst over the window limit answers 429 (token guessing throttled, limiter wraps auth)", async () => {
  limiter.resetRateLimiter();
  process.env.AGENT_RUN_MAX_PER_WINDOW = "2";
  process.env.AGENT_RUN_WINDOW_MS = "60000";
  // The limiter is a module singleton in the route; drain it with valid calls
  // (auth passes, pricing agent runs on the empty fixture DB).
  const statuses: number[] = [];
  for (let i = 0; i < 4; i++) {
    const res = await agentRun.POST(
      req("http://x/api/agent/run", { method: "POST", token: TEST_TOKEN, body: { agent: "pricing-agent" } }) as never,
    );
    statuses.push(res.status);
  }
  assert.equal(statuses[statuses.length - 1], 429, `4th burst call must be 429, got ${statuses.join(",")}`);
  delete process.env.AGENT_RUN_MAX_PER_WINDOW;
  delete process.env.AGENT_RUN_WINDOW_MS;
  limiter.resetRateLimiter();
});

test("agent/run POST: 429 carries Retry-After and a rate-limit error body", async () => {
  process.env.AGENT_RUN_MAX_PER_WINDOW = "1";
  process.env.AGENT_RUN_WINDOW_MS = "60000";
  limiter.resetRateLimiter();
  await agentRun.POST(req("http://x/api/agent/run", { method: "POST", token: TEST_TOKEN, body: { agent: "pricing-agent" } }) as never);
  const res = await agentRun.POST(req("http://x/api/agent/run", { method: "POST", token: TEST_TOKEN, body: { agent: "pricing-agent" } }) as never);
  assert.equal(res.status, 429);
  assert.ok(res.headers.get("retry-after"), "429 must carry Retry-After");
  const body = (await res.json()) as { error?: string };
  assert.match(body.error ?? "", /rate limit/i);
  delete process.env.AGENT_RUN_MAX_PER_WINDOW;
  delete process.env.AGENT_RUN_WINDOW_MS;
  limiter.resetRateLimiter();
});

test("agent/run POST: unauthenticated burst is throttled even faster (limiter before auth)", async () => {
  process.env.AGENT_RUN_MAX_PER_WINDOW = "2";
  process.env.AGENT_RUN_WINDOW_MS = "60000";
  limiter.resetRateLimiter();
  const statuses: number[] = [];
  for (let i = 0; i < 3; i++) {
    const res = await agentRun.POST(req("http://x/api/agent/run", { method: "POST", body: { agent: "pricing-agent" } }) as never);
    statuses.push(res.status);
  }
  // First two consume the window budget (401, budget spent), third is 429 -
  // anonymous traffic cannot outrun the budget.
  assert.equal(statuses[2], 429, `anonymous 3rd call must be 429, got ${statuses.join(",")}`);
  delete process.env.AGENT_RUN_MAX_PER_WINDOW;
  delete process.env.AGENT_RUN_WINDOW_MS;
  limiter.resetRateLimiter();
});

test("agent/run POST: AgentRun rows per hour are capped (durable, DB-backed)", async () => {
  limiter.resetRateLimiter();
  process.env.AGENT_RUN_MAX_PER_HOUR = "2";
  await db.agentRun.deleteMany({});
  const now = Date.now();
  await db.agentRun.create({ data: { agent: "pricing-agent", input: "{}", output: "{}", createdAt: new Date(now - 60_000) } });
  await db.agentRun.create({ data: { agent: "restock-agent", input: "{}", output: "{}", createdAt: new Date(now - 120_000) } });

  const res = await agentRun.POST(
    req("http://x/api/agent/run", { method: "POST", token: TEST_TOKEN, body: { agent: "pricing-agent" } }) as never,
  );
  assert.equal(res.status, 429, `POST with the hourly cap reached must be 429, got ${res.status}`);
  const body = (await res.json()) as { error?: string };
  assert.match(body.error ?? "", /hour/i);

  // Raising the cap lets the dispatch through again (same process, no restart).
  process.env.AGENT_RUN_MAX_PER_HOUR = "1000";
  const ok = await agentRun.POST(
    req("http://x/api/agent/run", { method: "POST", token: TEST_TOKEN, body: { agent: "pricing-agent" } }) as never,
  );
  assert.equal(ok.status, 200, "with the cap raised the dispatch must succeed");

  // Rows created more than an hour ago do not count: only a 2h-old row is
  // present and the cap is 1, so the dispatch must go through.
  await db.agentRun.deleteMany({});
  await db.agentRun.create({ data: { agent: "pricing-agent", input: "{}", output: "{}", createdAt: new Date(now - 2 * 60 * 60_000) } });
  process.env.AGENT_RUN_MAX_PER_HOUR = "1";
  limiter.resetRateLimiter();
  const staleOk = await agentRun.POST(
    req("http://x/api/agent/run", { method: "POST", token: TEST_TOKEN, body: { agent: "pricing-agent" } }) as never,
  );
  assert.equal(staleOk.status, 200, "old rows outside the 1h window must not count toward the cap");

  delete process.env.AGENT_RUN_MAX_PER_HOUR;
  limiter.resetRateLimiter();
});
