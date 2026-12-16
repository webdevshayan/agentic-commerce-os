# agentic-commerce-os touchpoint map

Feature -> exact files that must change. Fleet law 8 (Shayan, 2026-12-11):
every project keeps a find-anything-fast file; update it with every merged feature.

| Change | Files that must change |
| --- | --- |
| API auth perimeter (what is public) | `src/middleware.ts` (perimeter), `src/lib/api-allowlist.ts` (method-scoped public table), per-route `requireAdmin` in `src/app/api/admin/**` + `src/app/api/ai/**`; tests `tests/api-allowlist.test.mts` + `tests/admin-auth.test.mts` + `tests/ai-gate.test.mts` |
| Admin credential handling | `src/lib/admin-auth.ts` (constant-time compare, 503 unset / 401 wrong) + `ADMIN_TOKEN` env note in `README.md` |
| Agent dispatcher bounds | `src/app/api/agent/run/route.ts` (burst limiter + hourly cap), `src/lib/rate-limit.ts`, env `AGENT_RUN_MAX_PER_WINDOW` / `AGENT_RUN_WINDOW_MS` / `AGENT_RUN_MAX_PER_HOUR`, test `tests/agent-run-limit.test.mts` |
| New admin route | `src/app/api/admin/<area>/route.ts` (with `requireAdmin`), admin UI page under `src/app/admin/<area>/`, nothing in the allowlist |
| Order lifecycle / status transitions | `src/lib/transitions.ts` (legal-transition map), `src/app/api/admin/orders/[id]/route.ts`, order UI pages |
| Checkout flow | `src/app/api/orders/route.ts` (POST is public-allowlisted), `src/lib/cart-store.ts`, storefront pages `src/app/checkout/` |
| Catalog (products/categories) | `src/app/api/products/**`, `src/app/api/categories/**`, storefront pages, seed `prisma/seed.ts` |
| DB schema | `prisma/schema.prisma` + generated client usage in `src/lib/db.ts` (optional `DATABASE_URL` datasource override), seed `prisma/seed.ts` |
| Fraud flags / restock | `src/app/api/admin/fraud/[id]/route.ts`, `src/app/api/admin/restock/[id]/route.ts`, agent layer `src/lib/agents/**` |
| Stats dashboard (public) | `src/app/api/stats/route.ts` (allowlisted GET), `src/app/admin/overview/` aggregates |
| Testing the gate | `npx tsx --test tests/{admin-auth,api-allowlist,agent-run-limit,ai-gate}.test.mts` (20 tests), typecheck `npm run typecheck`, build `npm run build` |
