import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";

/** Typed error for route handlers with an HTTP status code. */
export class RouteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorResponse(err: unknown) {
  if (err instanceof RouteError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("[api]", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export function badRequest(message: string): RouteError {
  return new RouteError(400, message);
}

export function notFound(message = "Not found"): RouteError {
  return new RouteError(404, message);
}

export function conflict(message: string): RouteError {
  return new RouteError(409, message);
}

export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "P2002"
  );
}

/**
 * Checked alphabet for order codes: 32 symbols, no ambiguous glyphs
 * (no 0/O/1/I), so a code read aloud or typed by hand cannot be misread.
 */
export const ORDER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Random body length of an order code (after the ORD- prefix). */
export const ORDER_CODE_RANDOM_LEN = 10;

/**
 * Order code guarantee (agentic-commerce-os issue #2):
 *
 * 1. Randomness: the 10-char body is drawn by an unbiased CSPRNG
 *    (crypto.randomInt) over the 32-symbol alphabet, giving
 *    32^10 = 2^50 (about 1.1e15) combinations. The birthday bound
 *    puts the probability of ANY collision among one million orders
 *    at roughly 4.4e-4.
 * 2. Correctness never depends on that probability: Order.code carries a
 *    UNIQUE constraint, and POST /api/orders retries on a P2002 unique
 *    violation with a freshly generated code inside the same transaction
 *    (bounded attempts). A collision can therefore never persist as a
 *    wrong write - it degrades to a harmless retry.
 */
export function newOrderCode(): string {
  let body = "";
  for (let i = 0; i < ORDER_CODE_RANDOM_LEN; i++) {
    body += ORDER_CODE_ALPHABET[randomInt(ORDER_CODE_ALPHABET.length)];
  }
  return `ORD-${body}`;
}

/**
 * Validate a client-supplied idempotency key: printable ASCII, no spaces or
 * control characters, 1-128 characters after trimming. Returns null when the
 * header is absent; throws badRequest when present but malformed.
 */
export function checkoutIdempotencyKey(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const key = raw.trim();
  if (!key) throw badRequest("Idempotency-Key must not be empty");
  if (!/^[!-~]{1,128}$/.test(key)) {
    throw badRequest(
      "Idempotency-Key must be 1-128 printable ASCII characters without spaces"
    );
  }
  return key;
}
