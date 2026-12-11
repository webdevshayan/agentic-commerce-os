/**
 * Security suite, part 1: the route-level admin gate (issue #7 remediation 1).
 *
 * Every previously-open admin route module plus the agent dispatcher must:
 *   - answer 503 (deny-by-default, console disabled) when ADMIN_TOKEN is unset;
 *   - answer 401 when a wrong token is presented (constant-time compare path);
 *   - let a request through with the correct token (200/201 on real fixtures,
 *     never 401/503 - the handler itself ran).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { initTestDb, setAdminTokenEnv, TEST_TOKEN, WRONG_TOKEN, req, ctx } from "./security-helpers.mts";

initTestDb();
setAdminTokenEnv(TEST_TOKEN);

const overview = await import("@/app/api/admin/overview/route");
const products = await import("@/app/api/admin/products/route");
const productById = await import("@/app/api/admin/products/[id]/route");
const orders = await import("@/app/api/admin/orders/route");
const orderById = await import("@/app/api/admin/orders/[id]/route");
const customers = await import("@/app/api/admin/customers/route");
const agents = await import("@/app/api/admin/agents/route");
const fraudById = await import("@/app/api/admin/fraud/[id]/route");
const restockById = await import("@/app/api/admin/restock/[id]/route");
const agentRun = await import("@/app/api/agent/run/route");
const { db } = await import("@/lib/db");

// Fixtures (created once, one per dynamic route / mutation test).
const category = await db.category.create({ data: { name: "Sec Suite", slug: "sec-suite" } });
const patchProduct = await db.product.create({
  data: { name: "Patch Target", slug: "sec-patch-target", categoryId: category.id, priceCents: 2500, costCents: 900, stock: 3 },
});
const deleteProduct = await db.product.create({
  data: { name: "Delete Target", slug: "sec-delete-target", categoryId: category.id, priceCents: 1800, costCents: 700, stock: 1 },
});
const customer = await db.customer.create({ data: { email: "sec-suite@example.com", name: "Sec Suite" } });
const order = await db.order.create({
  data: {
    code: "SEC-0001",
    customerId: customer.id,
    email: customer.email,
    shippingName: "Sec Suite",
    shippingAddress: "1 Test Way",
    totalCents: 2500,
  },
});
const restockTask = await db.restockTask.create({
  data: { productId: patchProduct.id, qty: 5, reason: "security suite fixture" },
});
const fraudFlag = await db.fraudFlag.create({
  data: { email: customer.email, rule: "sec-suite", detail: "fixture" },
});

type Handler = () => Promise<Response>;

/** Every handler surface that was open before the sweep, by route file.
 *  Token is injected per scenario (undefined = no header at all). */
function allHandlers(token?: string): { route: string; method: string; call: Handler }[] {
  const r = (
    url: string,
    init: { method?: string; body?: unknown } = {},
  ): Request => req(url, { ...init, token });
  return [
    { route: "admin/overview", method: "GET", call: () => overview.GET(r("http://x/api/admin/overview")) },
    { route: "admin/products", method: "GET", call: () => products.GET(r("http://x/api/admin/products")) },
    {
      route: "admin/products",
      method: "POST",
      call: () =>
        products.POST(
          r("http://x/api/admin/products", {
            method: "POST",
            body: { name: "Suite Product", categoryId: category.id, priceCents: 1200, costCents: 500, stock: 2 },
          }) as never,
        ),
    },
    {
      route: "admin/products/[id]",
      method: "PATCH",
      call: () => productById.PATCH(r("http://x/api/admin/products/p1", { method: "PATCH", body: { stock: 9 } }) as never, ctx(patchProduct.id)),
    },
    {
      route: "admin/products/[id]",
      method: "DELETE",
      call: () => productById.DELETE(r("http://x/api/admin/products/p1", { method: "DELETE" }) as never, ctx(deleteProduct.id)),
    },
    { route: "admin/orders", method: "GET", call: () => orders.GET(r("http://x/api/admin/orders") as never) },
    { route: "admin/orders/[id]", method: "GET", call: () => orderById.GET(r("http://x/api/admin/orders/o1"), ctx(order.id)) },
    {
      route: "admin/orders/[id]",
      method: "PATCH",
      call: () => orderById.PATCH(r("http://x/api/admin/orders/o1", { method: "PATCH", body: { status: "PAID" } }), ctx(order.id)),
    },
    { route: "admin/customers", method: "GET", call: () => customers.GET(r("http://x/api/admin/customers")) },
    { route: "admin/agents", method: "GET", call: () => agents.GET(r("http://x/api/admin/agents")) },
    {
      route: "admin/fraud/[id]",
      method: "PATCH",
      call: () => fraudById.PATCH(r("http://x/api/admin/fraud/f1", { method: "PATCH", body: { status: "reviewed" } }) as never, ctx(fraudFlag.id)),
    },
    {
      route: "admin/restock/[id]",
      method: "PATCH",
      call: () => restockById.PATCH(r("http://x/api/admin/restock/r1", { method: "PATCH", body: { status: "ordered" } }) as never, ctx(restockTask.id)),
    },
    { route: "agent/run", method: "GET", call: () => agentRun.GET(r("http://x/api/agent/run")) },
    {
      route: "agent/run",
      method: "POST",
      call: () =>
        agentRun.POST(r("http://x/api/agent/run", { method: "POST", body: { agent: "pricing-agent" } }) as never),
    },
  ];
}

const EXPECTED_OK: Record<string, number> = {
  "admin/overview GET": 200,
  "admin/products GET": 200,
  "admin/products POST": 201,
  "admin/products/[id] PATCH": 200,
  "admin/products/[id] DELETE": 200,
  "admin/orders GET": 200,
  "admin/orders/[id] GET": 200,
  "admin/orders/[id] PATCH": 200,
  "admin/customers GET": 200,
  "admin/agents GET": 200,
  "admin/fraud/[id] PATCH": 200,
  "admin/restock/[id] PATCH": 200,
  "agent/run GET": 200,
  "agent/run POST": 200,
};

test("scenario A: ADMIN_TOKEN unset - every admin route answers 503 (deny-by-default)", async () => {
  setAdminTokenEnv(undefined);
  try {
    for (const h of allHandlers()) {
      const res = await h.call();
      assert.equal(res.status, 503, `${h.route} ${h.method} must be 503 without ADMIN_TOKEN, got ${res.status}`);
    }
  } finally {
    setAdminTokenEnv(TEST_TOKEN);
  }
});

test("scenario B: wrong token - every admin route answers 401", async () => {
  setAdminTokenEnv(TEST_TOKEN);
  for (const h of allHandlers(WRONG_TOKEN)) {
    const res = await h.call().catch(() => null);
    // Route handlers never throw for auth failures, but a wrong-token request
    // must never reach the handler body, so 401 for all surfaces.
    const status = res ? res.status : 0;
    assert.equal(status, 401, `${h.route} ${h.method} must be 401 with a wrong token, got ${status}`);
  }
});

test("scenario C: correct token - handlers run (200/201, never 401/503)", async () => {
  setAdminTokenEnv(TEST_TOKEN);
  for (const h of allHandlers(TEST_TOKEN)) {
    const res = await h.call();
    const key = `${h.route} ${h.method}`;
    assert.equal(res.status, EXPECTED_OK[key], `${key} must answer ${EXPECTED_OK[key]} with the right token, got ${res.status}`);
    assert.notEqual(res.status, 401);
    assert.notEqual(res.status, 503);
  }
});
