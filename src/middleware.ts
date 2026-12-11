import { NextResponse, type NextRequest } from "next/server";
import { isPublicApiRoute } from "@/lib/api-allowlist";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * Deny-by-default perimeter for the API surface (issue #7 remediation 3).
 *
 * The allowlist in src/lib/api-allowlist.ts names every public storefront
 * route explicitly; everything else under /api/* must present the admin
 * token exactly like the per-route checks do (same requireAdmin helper -
 * 503 when ADMIN_TOKEN is unset, 401 on a wrong token, constant-time
 * compare). Storefront pages are not matched, so page rendering is
 * unaffected; public API reads stay public by name, not by default.
 *
 * Node runtime is required because the shared admin gate uses node:crypto's
 * constant-time compare.
 */
export async function middleware(req: NextRequest): Promise<Response> {
  if (isPublicApiRoute(req.method, req.nextUrl.pathname)) {
    return NextResponse.next();
  }
  const denied = requireAdmin(req);
  if (denied) return denied;
  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: ["/api/:path*"],
};
