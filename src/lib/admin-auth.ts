import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

/**
 * Internal admin API gate (b1 hardening for the commerce-os MVP).
 *
 * Contract:
 *  - ADMIN_TOKEN unset  -> every admin route answers 503 with the cure in the
 *    error message. The dashboards fail loud instead of silently serving
 *    operational data to the public internet.
 *  - ADMIN_TOKEN set    -> every admin route requires the token via
 *    `Authorization: Bearer <token>` or the `x-admin-token` header; anything
 *    else answers 401. Comparison is constant-time.
 *
 * The public storefront routes are NOT gated; this layer only guards
 * /api/admin/* and /api/agent/run (the trigger surface for the agents).
 */

export const ADMIN_TOKEN_HEADER = "x-admin-token";

/** localStorage key the admin UI stores the operator token under. */
export const ADMIN_TOKEN_STORAGE_KEY = "adminToken";

function expectedToken(): string | undefined {
  const t = process.env.ADMIN_TOKEN?.trim();
  return t ? t : undefined;
}

function tokensEqual(presented: string, expected: string): boolean {
  const a = Buffer.from(presented, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    // Length differs: still burn a comparison so the failure mode does not
    // leak length via timing.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Returns a JSON error response when the request may not pass, null when allowed. */
export function requireAdmin(req: Request): NextResponse | null {
  const expected = expectedToken();
  if (!expected) {
    return NextResponse.json(
      {
        error:
          "admin API disabled: set ADMIN_TOKEN in the environment, then send the token via Authorization: Bearer <token> or the x-admin-token header",
      },
      { status: 503 },
    );
  }

  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice("bearer ".length).trim()
    : "";
  const headerToken = req.headers.get(ADMIN_TOKEN_HEADER)?.trim() ?? "";
  const presented = bearer || headerToken;

  if (!presented || !tokensEqual(presented, expected)) {
    return NextResponse.json(
      { error: "admin API requires a valid admin token" },
      { status: 401 },
    );
  }
  return null;
}
