/**
 * Contract tests for order code generation (issue #2, scope item 1).
 *
 * The guarantee under test: an order code is a fixed-length string over a
 * checked 32-symbol alphabet drawn with an unbiased CSPRNG, giving a 2^50
 * code space (~1.1e15). The database UNIQUE constraint plus the bounded
 * P2002 retry in POST /api/orders turn any residual collision into a
 * harmless retry instead of a wrong write. Randomness makes collisions rare;
 * the unique index + retry make them impossible to persist.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newOrderCode,
  ORDER_CODE_ALPHABET,
  ORDER_CODE_RANDOM_LEN,
} from "../src/lib/api-helpers";

/** ORD- prefix + fixed-length body over the checked alphabet (no 0/1/I/O). */
const CODE_RE = /^ORD-[A-HJ-NP-Z2-9]{10}$/;

test("alphabet is the checked 32-symbol set without ambiguous characters", () => {
  assert.equal(ORDER_CODE_ALPHABET.length, 32);
  assert.equal(new Set(ORDER_CODE_ALPHABET).size, 32);
  assert.equal(ORDER_CODE_ALPHABET, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
  for (const banned of ["0", "1", "I", "O"]) {
    assert.ok(!ORDER_CODE_ALPHABET.includes(banned), `alphabet must exclude ${banned}`);
  }
  assert.equal(ORDER_CODE_RANDOM_LEN, 10);
});

test("every generated code matches the fixed-format contract", () => {
  for (let i = 0; i < 5_000; i++) {
    const code = newOrderCode();
    assert.match(code, CODE_RE, `code ${code} violates the format contract`);
    assert.equal(code.length, 14);
  }
});

test("codes are unique across a large sample (birthday-space sanity)", () => {
  const seen = new Set<string>();
  const N = 50_000;
  for (let i = 0; i < N; i++) seen.add(newOrderCode());
  assert.equal(seen.size, N, "collision inside a 50k sample means the space is too small");
});

test("characters are drawn uniformly from the alphabet (no modulo bias)", () => {
  const counts = new Map<string, number>();
  for (const ch of ORDER_CODE_ALPHABET) counts.set(ch, 0);
  const samples = 100_000;
  for (let i = 0; i < samples; i++) {
    for (const ch of newOrderCode().slice(4)) {
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
  }
  const total = samples * ORDER_CODE_RANDOM_LEN;
  const expected = total / ORDER_CODE_ALPHABET.length; // ~31250
  for (const [ch, n] of counts) {
    assert.ok(
      n > expected * 0.6 && n < expected * 1.4,
      `character ${ch} drawn ${n} times, expected ~${expected}`
    );
  }
});
