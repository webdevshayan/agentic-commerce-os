/**
 * Fraud-flag admin action audit tests (issue #2, scope item 3).
 *
 * Contract: every state-changing admin action on a fraud flag
 * (confirm / dismiss / reopen, plus the legacy status field) writes a
 * FraudFlagAction audit row in the same transaction as the flag update.
 * Nothing outside /api/admin/** may change a flag's status, and the agent
 * layer may only create flags, never mutate them.
 *
 * Born-red: the current PATCH supports only { status: open|reviewed } and
 * writes no audit trail at all.
 * Born-green pins: 404/400 validation for the legacy field, the runtime
 * "public endpoints cannot touch flag status" behavior, and a structural
 * source scan that keeps fraudFlag mutations inside /api/admin only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
// helpers first: it pins the datasource URL before route modules evaluate
import { jsonPatch, jsonPost, resetDb, seedCatalog, seedOrderWithFlag, testDb } from "./helpers";
import { PATCH } from "../src/app/api/admin/fraud/[id]/route";
import { POST as runAgent } from "../src/app/api/agent/run/route";
import { POST as placeOrderRoute } from "../src/app/api/orders/route";

function patchFlag(id: string, body: unknown) {
  return PATCH(jsonPatch(`/api/admin/fraud/${id}`, body), {
    params: Promise.resolve({ id }),
  });
}

test.beforeEach(resetDb);

// --- explicit actions with audit trail (born-red) -----------------------------

test("confirm sets the flag reviewed and writes an audit row", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, { action: "confirm", note: "verified with the carrier" });
  assert.equal(res.status, 200);

  const flag = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });
  assert.equal(flag.status, "reviewed");
  assert.ok(flag.resolvedAt);

  const actions = await testDb.fraudFlagAction.findMany({ where: { flagId } });
  assert.equal(actions.length, 1);
  assert.equal(actions[0].action, "confirm");
  assert.equal(actions[0].fromStatus, "open");
  assert.equal(actions[0].toStatus, "reviewed");
  assert.equal(actions[0].note, "verified with the carrier");
});

test("dismiss sets the flag reviewed and records the false-positive verdict", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, { action: "dismiss", note: "customer confirmed address" });
  assert.equal(res.status, 200);

  const flag = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });
  assert.equal(flag.status, "reviewed");

  const action = await testDb.fraudFlagAction.findFirstOrThrow({ where: { flagId } });
  assert.equal(action.action, "dismiss");
  assert.equal(action.fromStatus, "open");
  assert.equal(action.toStatus, "reviewed");
});

test("reopen puts a reviewed flag back to open with an audit row", async () => {
  const { flagId } = await seedOrderWithFlag({ status: "reviewed" });
  const res = await patchFlag(flagId, { action: "reopen" });
  assert.equal(res.status, 200);

  const flag = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });
  assert.equal(flag.status, "open");
  assert.equal(flag.resolvedAt, null);

  const action = await testDb.fraudFlagAction.findFirstOrThrow({ where: { flagId } });
  assert.equal(action.action, "reopen");
  assert.equal(action.fromStatus, "reviewed");
  assert.equal(action.toStatus, "open");
});

// --- legacy status field (pin for compatibility + audit coverage, red) -------

test("legacy { status } still works AND writes a status_change audit row", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, { status: "reviewed" });
  assert.equal(res.status, 200);

  const flag = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });
  assert.equal(flag.status, "reviewed");

  const action = await testDb.fraudFlagAction.findFirstOrThrow({ where: { flagId } });
  assert.equal(action.action, "status_change");
  assert.equal(action.fromStatus, "open");
  assert.equal(action.toStatus, "reviewed");
});

// --- validation (404 pin born-green; 400s for the new fields born-red) -------

test("unknown flag id returns 404 (pin)", async () => {
  const res = await patchFlag("does-not-exist", { action: "confirm" });
  assert.equal(res.status, 404);
});

test("unknown action is rejected with 400", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, { action: "nuke" });
  assert.equal(res.status, 400);
  assert.equal(await testDb.fraudFlagAction.count(), 0);
});

test("action and status together is rejected with 400", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, { action: "confirm", status: "reviewed" });
  assert.equal(res.status, 400);
});

test("neither action nor status is rejected with 400", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, {});
  assert.equal(res.status, 400);
});

test("overlong note is rejected with 400 (500-char bound)", async () => {
  const { flagId } = await seedOrderWithFlag();
  const res = await patchFlag(flagId, { action: "confirm", note: "x".repeat(501) });
  assert.equal(res.status, 400);
});

// --- public endpoints cannot trigger flag actions -----------------------------

test("fraud-watch agent run creates flags but never mutates flag status", async () => {
  const { flagId } = await seedOrderWithFlag();
  const before = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });

  const res = await runAgent(jsonPost("/api/agent/run", { agent: "fraud-watch" }));
  assert.equal(res.status, 200);

  const after = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });
  assert.equal(after.status, before.status);
  assert.equal(await testDb.fraudFlagAction.count(), 0, "no audit rows outside admin actions");
});

test("a public checkout cannot change any fraud flag status", async () => {
  const { flagId } = await seedOrderWithFlag();
  const catalog = await seedCatalog([
    { slug: "p", name: "P", priceCents: 1000, stock: 5 },
  ]);
  const res = await placeOrderRoute(
    jsonPost("/api/orders", {
      email: "flagged@example.com",
      name: "Flagged",
      shippingAddress: "1 Main St",
      items: [{ productId: catalog[0].id, qty: 1 }],
      // hostile payload trying to reach the flag through the order body:
      flagId,
      fraudFlag: { id: flagId, status: "reviewed" },
    })
  );
  assert.equal(res.status, 201);

  const flag = await testDb.fraudFlag.findUniqueOrThrow({ where: { id: flagId } });
  assert.equal(flag.status, "open");
  assert.equal(await testDb.fraudFlagAction.count(), 0);
});

// --- structural guard: fraudFlag mutations live only under /api/admin --------

function listRouteFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listRouteFiles(full));
    else if (entry === "route.ts") out.push(full);
  }
  return out;
}

test("fraudFlag state mutations appear only in admin route files", () => {
  const apiDir = path.resolve(__dirname, "../src/app/api");
  const mutationRe = /fraudFlag\.(update|updateMany|upsert|delete|deleteMany)\b/;
  for (const file of listRouteFiles(apiDir)) {
    const src = readFileSync(file, "utf8");
    if (mutationRe.test(src)) {
      assert.ok(
        file.includes(`${path.sep}admin${path.sep}`),
        `fraudFlag mutation found outside admin surface: ${file}`
      );
    }
  }
});
