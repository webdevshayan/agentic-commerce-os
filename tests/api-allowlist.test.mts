/**
 * Security suite, part 2: the middleware allowlist (issue #7 remediation 3).
 *
 * The allowlist is an explicit, auditable table of the public storefront API
 * surface (method + path pattern). Anything under /api/* that is not on it
 * must pass the same admin gate the routes use. The middleware is a thin
 * adapter over the same helpers, so both layers are exercised here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { initTestDb, setAdminTokenEnv, TEST_TOKEN, req } from "./security-helpers.mts";

initTestDb();
setAdminTokenEnv(TEST_TOKEN);

const allowlist = await import("@/lib/api-allowlist");
const { middleware, config } = await import("@/middleware");
const { NextRequest } = await import("next/server");

function nextReq(path: string, method = "GET"): InstanceType<typeof NextRequest> {
  return new NextRequest(`http://x${path}`, { method }) as InstanceType<typeof NextRequest>;
}

test("allowlist table is explicit and auditable", () => {
  const entries = allowlist.PUBLIC_API_ALLOWLIST as { method: string; pattern: string }[];
  assert.ok(Array.isArray(entries) && entries.length >= 7, "allowlist must enumerate the public routes");
  const printed = entries.map((e) => `${e.method} ${e.pattern}`).sort().join("\n");
  // The exact storefront surface, by name - nothing vague.
  assert.match(printed, /GET \/api\/categories/);
  assert.match(printed, /GET \/api\/products/);
  assert.match(printed, /GET \/api\/products\/\[slug\]/);
  assert.match(printed, /GET \/api\/orders/);
  assert.match(printed, /POST \/api\/orders/);
  assert.match(printed, /GET \/api\/orders\/\[code\]/);
  assert.match(printed, /GET \/api\/stats/);
});

test("allowlisted public routes pass", () => {
  const cases: [string, string][] = [
    ["GET", "/api/categories"],
    ["GET", "/api/products"],
    ["GET", "/api/products/tea-cup-1"],
    ["GET", "/api/orders?email=a@b.co"],
    ["POST", "/api/orders"],
    ["GET", "/api/orders/ORD-10001"],
    ["GET", "/api/stats"],
  ];
  for (const [method, path] of cases) {
    assert.equal(
      allowlist.isPublicApiRoute(method, path.split("?")[0]),
      true,
      `${method} ${path} must be public`,
    );
  }
});

test("everything else under /api requires the gate", () => {
  const cases: [string, string][] = [
    ["GET", "/api/admin/overview"],
    ["POST", "/api/admin/products"],
    ["PATCH", "/api/admin/orders/1"],
    ["DELETE", "/api/admin/products/1"],
    ["GET", "/api/agent/run"],
    ["POST", "/api/agent/run"],
    // a wrong method on a public route is NOT public
    ["POST", "/api/stats"],
    ["DELETE", "/api/products"],
    ["PATCH", "/api/orders"],
  ];
  for (const [method, path] of cases) {
    assert.equal(
      allowlist.isPublicApiRoute(method, path),
      false,
      `${method} ${path} must require the admin gate`,
    );
  }
  // and the public method stays public:
  assert.equal(allowlist.isPublicApiRoute("GET", "/api/orders"), true);
});

test("middleware passes public storefront routes through", async () => {
  setAdminTokenEnv(undefined); // even with the console disabled, the storefront stays up
  try {
    const res = await middleware(nextReq("/api/stats"), null as never);
    assert.equal(res.status, 200, "public route passes even when ADMIN_TOKEN is unset");
    assert.equal(allowlist.isPublicApiRoute("GET", "/api/stats"), true);
  } finally {
    setAdminTokenEnv(TEST_TOKEN);
  }
});

test("middleware denies admin routes: 401 wrong token, 503 unset", async () => {
  setAdminTokenEnv(TEST_TOKEN);
  const denied = await middleware(nextReq("/api/admin/overview"), null as never);
  assert.equal(denied.status, 401, "admin route without a token must be 401 through the middleware");

  setAdminTokenEnv(undefined);
  try {
    const disabled = await middleware(nextReq("/api/admin/overview"), null as never);
    assert.equal(disabled.status, 503, "admin route with unset ADMIN_TOKEN must be 503 through the middleware");
  } finally {
    setAdminTokenEnv(TEST_TOKEN);
  }
});

test("middleware matcher covers the whole /api surface", () => {
  const matcher = (config as { matcher: string[] }).matcher;
  assert.ok(matcher.includes("/api/:path*"), `matcher must cover /api/*, got ${JSON.stringify(matcher)}`);
});
