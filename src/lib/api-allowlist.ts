/**
 * The public API allowlist (issue #7 remediation 3).
 *
 * An explicit, auditable table of every storefront API surface that may be
 * called without the admin token. Method-scoped: a different method on the
 * same path is NOT public. Anything under /api/* not listed here is gated by
 * src/middleware.ts plus the per-route requireAdmin checks (defense in
 * depth - the middleware is the perimeter, the routes are the wall).
 *
 * Public-by-design (v1 product decisions, confirmed by the 2026-12-11 sweep):
 *  - catalog reads: categories, products, product by slug
 *  - order placement (POST /api/orders, storefront checkout)
 *  - order lookup (GET /api/orders?email=, GET /api/orders/[code], tracking)
 *  - the /stats dashboard (public aggregate counters)
 */

export interface AllowlistEntry {
  method: string;
  /** Path pattern; a `[segment]` matches exactly one path segment. */
  pattern: string;
}

export const PUBLIC_API_ALLOWLIST: readonly AllowlistEntry[] = [
  { method: "GET", pattern: "/api/categories" },
  { method: "GET", pattern: "/api/products" },
  { method: "GET", pattern: "/api/products/[slug]" },
  { method: "GET", pattern: "/api/orders" },
  { method: "POST", pattern: "/api/orders" },
  { method: "GET", pattern: "/api/orders/[code]" },
  { method: "GET", pattern: "/api/stats" },
];

function segments(pathname: string): string[] {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return trimmed.split("/").filter(Boolean);
}

/**
 * True when this method + path is on the public allowlist. The query string
 * is not part of the decision (callers pass nextUrl.pathname).
 */
export function isPublicApiRoute(method: string, pathname: string): boolean {
  const methodUpper = method.toUpperCase();
  const path = segments(pathname);
  if (path.length === 0 || path[0] !== "api") return false;

  for (const entry of PUBLIC_API_ALLOWLIST) {
    if (entry.method.toUpperCase() !== methodUpper) continue;
    const pattern = segments(entry.pattern);
    if (pattern.length !== path.length) continue;
    const match = pattern.every(
      (seg, i) => (seg.startsWith("[") && seg.endsWith("]")) || seg === path[i],
    );
    if (match) return true;
  }
  return false;
}
