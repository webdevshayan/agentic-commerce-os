/**
 * Checkout edge-case tests for POST /api/orders (issue #2, scope item 2).
 *
 * Born-red (catch real bugs in the current implementation):
 *   - qty <= 0 / non-integer / over-limit quantities were silently clamped,
 *     mutating the customer's intent instead of rejecting the request.
 *   - duplicate submits with the same Idempotency-Key created two orders.
 *   - invalid idempotency keys were ignored instead of rejected.
 * Born-green (pins protecting correct behavior from regression):
 *   - server-side re-pricing (client-supplied prices are never trusted).
 *   - out-of-stock race (conditional decrement inside the transaction).
 *   - transaction rollback when a later line item fails the stock check.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// helpers first: it pins the datasource URL before route modules evaluate
import { jsonPost, resetDb, seedCatalog, testDb, type SeededProduct } from "./helpers";
import { POST } from "../src/app/api/orders/route";
let catalog: SeededProduct[];

test.beforeEach(async () => {
  await resetDb();
  catalog = await seedCatalog([
    { slug: "widget-a", name: "Widget A", priceCents: 1999, stock: 10 },
    { slug: "widget-b", name: "Widget B", priceCents: 499, stock: 3 },
    { slug: "bulk-c", name: "Bulk C", priceCents: 100, stock: 500 },
  ]);
});

async function placeOrder(items: Array<{ productId: string; qty: number }>, headers: Record<string, string> = {}) {
  return POST(
    jsonPost(
      "/api/orders",
      {
        email: "customer@example.com",
        name: "Test Customer",
        shippingAddress: "1 Main St",
        items,
      },
      headers
    )
  );
}

// --- quantity validation (born-red: clamping silently mutated intent) -------

test("qty of 0 is rejected with 400, not silently bumped to 1", async () => {
  const res = await placeOrder([{ productId: catalog[0].id, qty: 0 }]);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /qty/i);
  assert.equal(await testDb.order.count(), 0);
});

test("negative qty is rejected with 400", async () => {
  const res = await placeOrder([{ productId: catalog[0].id, qty: -2 }]);
  assert.equal(res.status, 400);
  assert.equal(await testDb.order.count(), 0);
});

test("non-integer qty is rejected with 400", async () => {
  const res = await placeOrder([{ productId: catalog[0].id, qty: 2.5 }]);
  assert.equal(res.status, 400);
  assert.equal(await testDb.order.count(), 0);
});

test("qty above the per-line limit of 99 is rejected with 400", async () => {
  const res = await placeOrder([{ productId: catalog[2].id, qty: 100 }]);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /99/);
  assert.equal(await testDb.order.count(), 0);
});

test("boundary quantities 1 and 99 are accepted (pin)", async () => {
  const one = await placeOrder([{ productId: catalog[0].id, qty: 1 }]);
  assert.equal(one.status, 201);
  const ninetyNine = await placeOrder([{ productId: catalog[2].id, qty: 99 }]);
  assert.equal(ninetyNine.status, 201);
  assert.equal(await testDb.order.count(), 2);
});

// --- price drift (born-green pin: server re-prices from the DB) --------------

test("client-supplied prices are ignored; totals come from the database", async () => {
  const res = await placeOrder([
    { productId: catalog[0].id, qty: 2, unitPriceCents: 1, priceCents: 1 },
  ] as never);
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.order.totalCents, 1999 * 2);

  const order = await testDb.order.findFirstOrThrow({ include: { items: true } });
  assert.equal(order.totalCents, 1999 * 2);
  assert.equal(order.items[0].unitPriceCents, 1999);
});

// --- out-of-stock race (born-green pin: conditional decrement in the tx) -----

test("concurrent checkouts for the last unit: exactly one wins, one gets 409", async () => {
  const [last] = await seedCatalog([{ slug: "last", name: "Last Unit", priceCents: 999, stock: 1 }]);
  const [resA, resB] = await Promise.allSettled([
    placeOrder([{ productId: last.id, qty: 1 }]),
    placeOrder([{ productId: last.id, qty: 1 }]),
  ]);
  const statuses = resA.status === "fulfilled" && resB.status === "fulfilled"
    ? [resA.value.status, resB.value.status].sort()
    : [resA.status, resB.status];
  assert.deepEqual(statuses, [201, 409]);

  const product = await testDb.product.findUniqueOrThrow({ where: { id: last.id } });
  assert.equal(product.stock, 0);
  assert.equal(await testDb.order.count(), 1);
});

test("failed line item rolls the whole checkout back (pin)", async () => {
  const res = await placeOrder([
    { productId: catalog[0].id, qty: 1 }, // stock ok
    { productId: catalog[1].id, qty: 5 }, // stock 3 -> conflict
  ]);
  assert.equal(res.status, 409);
  const productA = await testDb.product.findUniqueOrThrow({ where: { id: catalog[0].id } });
  assert.equal(productA.stock, catalog[0].stock, "stock must be untouched after rollback");
  assert.equal(await testDb.order.count(), 0);
});

// --- duplicate submit / idempotency (born-red: two orders were created) ------

test("duplicate submit with the same Idempotency-Key creates exactly one order", async () => {
  const headers = { "Idempotency-Key": "test-key-1" };
  const first = await placeOrder([{ productId: catalog[0].id, qty: 2 }], headers);
  assert.equal(first.status, 201);
  const second = await placeOrder([{ productId: catalog[0].id, qty: 2 }], headers);
  assert.equal(second.status, 201);

  const firstBody = await first.json();
  const secondBody = await second.json();
  assert.equal(secondBody.order.code, firstBody.order.code, "replay must return the original code");
  assert.equal(await testDb.order.count(), 1);
  assert.equal(await testDb.checkoutIdempotency.count(), 1);
});

test("replayed response carries Idempotency-Replayed: true and the stored body", async () => {
  const headers = { "Idempotency-Key": "test-key-replay" };
  const first = await placeOrder([{ productId: catalog[1].id, qty: 1 }], headers);
  const second = await placeOrder([{ productId: catalog[1].id, qty: 1 }], headers);

  assert.equal(second.headers.get("Idempotency-Replayed"), "true");
  const firstBody = await first.json();
  const secondBody = await second.json();
  assert.deepEqual(secondBody, firstBody);
});

test("distinct idempotency keys create distinct orders (pin)", async () => {
  const a = await placeOrder([{ productId: catalog[0].id, qty: 1 }], { "Idempotency-Key": "key-a" });
  const b = await placeOrder([{ productId: catalog[0].id, qty: 1 }], { "Idempotency-Key": "key-b" });
  const bodyA = await a.json();
  const bodyB = await b.json();
  assert.notEqual(bodyB.order.code, bodyA.order.code);
  assert.equal(await testDb.order.count(), 2);
});

test("checkout without an idempotency key works and stores no key row (pin)", async () => {
  const res = await placeOrder([{ productId: catalog[0].id, qty: 1 }]);
  assert.equal(res.status, 201);
  assert.equal(await testDb.checkoutIdempotency.count(), 0);
});

test("invalid idempotency keys are rejected with 400", async () => {
  // Note: a value containing a raw newline cannot be sent at all - the HTTP
  // layer (undici Headers) rejects it before a request exists. These are the
  // malformed shapes that CAN reach the server.
  for (const key of ["", "   ", "x".repeat(129), "key with spaces"]) {
    const res = await placeOrder([{ productId: catalog[0].id, qty: 1 }], {
      "Idempotency-Key": key,
    });
    assert.equal(res.status, 400, `key ${JSON.stringify(key)} must be rejected`);
  }
  assert.equal(await testDb.order.count(), 0);
});
