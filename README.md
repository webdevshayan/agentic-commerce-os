# Agentic Commerce OS

A fully AI-agentic e-commerce platform in a single Next.js app backed by a SQLite file.
Public storefront with a **public stats dashboard**, internal operations dashboards, and
a deterministic agent layer — **zero external services, zero API keys, zero sign-ins**
(MVP: admin is unauthenticated and labeled as internal).

Every agent decision is real math over real database rows: margin arithmetic over
cost/price columns, 14-day rolling reorder points over order history, keyword routing
over support messages, co-purchase counts over order items, and velocity rules over
order timestamps. No mocked output anywhere.

## Quick start

```bash
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000. The seed is deterministic and idempotent (wipes and rebuilds
`prisma/dev.db`). Production-style check: `npm run build && npm start`. Try tracking
`ORD-10001` or looking up orders for `ava.thompson@example.com` after seeding.

## Admin access (required from day one)

The internal dashboards and the agent dispatcher are token-gated, not open:

1. Run the server with `ADMIN_TOKEN` set — e.g. `ADMIN_TOKEN=change-me npm run dev`.
2. Open `/admin`, paste the token into the amber banner, press **Unlock** — it is stored
   in your browser's localStorage and sent as `x-admin-token` on every admin call.
   `Authorization: Bearer <token>` works too (API clients, curl).
3. Without the variable set, every admin route answers **503** with the cure in the
   message (the API fails loud, it never silently serves operational data); with it set,
   missing or wrong tokens answer **401**. Storefront routes are unaffected.

```bash
# API example
curl -H 'x-admin-token: change-me' http://localhost:3000/api/admin/overview
```

### API perimeter (middleware allowlist)

A `src/middleware.ts` guard enforces the same token rule at the perimeter:
the public storefront API surface is an explicit allowlist in
`src/lib/api-allowlist.ts` (`GET` categories / products / product by slug /
orders by email / order by code / stats, plus `POST` orders for checkout) and
everything else under `/api/*` requires the admin token. The allowlist is
method-scoped - another verb on a public path is not public. Routes keep
their own `requireAdmin` checks, so the perimeter and the wall fail closed
independently.

### Agent dispatcher bounds

`POST /api/agent/run` is layered to stay cheap and bounded:

1. Burst limiter (fixed window, per process) - runs before the token check so
   guessing and abuse are throttled together. Over the limit -> `429` with
   `Retry-After`.
2. Admin token (same gate as everywhere else).
3. Durable hourly cap on `AgentRun` rows (DB-backed, holds across restarts) -
   over the cap -> `429` until the window drains.

| Env | Default | Meaning |
| --- | --- | --- |
| `AGENT_RUN_MAX_PER_WINDOW` | `10` | max dispatches per burst window |
| `AGENT_RUN_WINDOW_MS` | `60000` | burst window length (ms) |
| `AGENT_RUN_MAX_PER_HOUR` | `120` | max `AgentRun` rows per rolling hour |
| `DATABASE_URL` | *(unset)* | optional Prisma datasource override; unset = the schema default `file:./dev.db` |

Security regression tests live in `tests/*.test.mts` (node:test via tsx, zero
new dependencies) and run against a throwaway SQLite file:
`npx tsx --test tests/admin-auth.test.mts tests/api-allowlist.test.mts tests/agent-run-limit.test.mts`.

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Prisma + SQLite (file DB, generated — never committed)
- zustand (cart state), lucide-react (icons), sonner (toasts)

## Surfaces

| Route | Who | What |
| --- | --- | --- |
| `/` | public | catalog with search + category filter |
| `/product/[slug]` | public | product detail, add to cart |
| `/checkout` | public | cart -> order with code, stock decremented |
| `/track/[code]` | public | order status timeline by code |
| `/orders` | public | order lookup by email |
| `/stats` | public | real aggregates: revenue, units, best sellers, 30-day volume |
| `/admin` | internal | overview: revenue today/7d/30d, status mix, low stock, agent feed |
| `/admin/products` | internal | product CRUD (cost, price, stock, lead time, active) |
| `/admin/orders` | internal | stock-aware status transitions (placed -> paid -> shipped -> delivered; cancel returns stock) |
| `/admin/customers` | internal | customers with order counts + lifetime value |
| `/admin/agents` | internal | agent registry, trigger buttons, run log, restock tasks, fraud flags, support inbox |

## API

Public: `/api/products`, `/api/products/[slug]`, `/api/categories`, `/api/orders`
(POST create, GET `[code]`), `/api/stats`.
Internal: `/api/admin/overview`, `/api/admin/products[/id]`, `/api/admin/orders[/id]`
(PATCH stock-aware transitions), `/api/admin/customers`, `/api/admin/agents`,
`/api/admin/restock/[id]` (PATCH), `/api/admin/fraud/[id]` (PATCH).
Agents: `POST /api/agent/run` `{ agent }`, plus `GET /api/admin/agents` for the full log.

## Agents (deterministic)

| Agent | Logic |
| --- | --- |
| `pricing-agent` | margin guardrails per product (cost vs price vs 14-day velocity) -> raise/lower suggestions |
| `restock-agent` | 14-day average daily sales + lead time -> reorder point; below par -> restock tasks |
| `support-triage` | keyword routing of support messages -> priority + queue |
| `recommend-agent` | co-purchase counts over order items -> per-product recommendations |
| `fraud-watch` | order velocity per email + shipping/billing mismatch -> fraud flags |

Automation: order placement reserves stock; stock under reorder point auto-creates a
restock task; every agent run is persisted in `AgentRun` (agent, input, output JSON,
timestamp) and rendered in `/admin/agents`.

## Data

Seed: 16 products across 4 categories (real cost/price/stock), 25 customers, 300+ orders
over 30 days with co-purchase patterns, 20 support messages, seeded fraud-pattern orders,
restock tasks and agent runs.

## Notes

- `prisma/dev.db` is generated; never commit databases or `.env` files.
- Admin is intentionally unauthenticated for the MVP and flagged with an internal-use
  banner on every screen; production hardening is tracked in the roadmap.
