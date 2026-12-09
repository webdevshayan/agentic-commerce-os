import type { AgentDef } from "../types";
import { runPricingAgent } from "./pricing";
import { runRestockAgent } from "./restock";
import { runSupportTriageAgent } from "./support";
import { runRecommendAgent } from "./recommend";
import { runFraudWatchAgent } from "./fraud";

export const AGENTS: AgentDef[] = [
  {
    key: "pricing-agent",
    name: "Pricing Agent",
    tagline: "Margin guardrails on fast movers",
    description:
      "Scans the catalog for thin-margin products with high sales velocity and slow-moving high-margin items, then proposes price adjustments inside the guardrails.",
    bullets: [
      "Margin below 18% with 5+ units sold in 14 days proposes a +10% price",
      "Margin above 55% with 1 or fewer units in 14 days proposes a -8% price test",
      "Suggestions only - prices are never changed automatically",
    ],
  },
  {
    key: "restock-agent",
    name: "Restock Agent",
    tagline: "Reorder-point math on live stock",
    description:
      "Computes reorder points from 14-day average daily sales plus supplier lead time, and opens deduped restock tasks for anything at or below the threshold.",
    bullets: [
      "Reorder point = ceil(avg daily sales x lead time) + 3 units safety",
      "Auto-creates RestockTask rows (deduped per product while open)",
      "Suggested quantity covers lead time plus 14 days of demand",
    ],
  },
  {
    key: "support-triage",
    name: "Support Triage",
    tagline: "Keyword routing for the inbox",
    description:
      "Routes support messages into priority levels and queues (billing, logistics, product, account, general) using deterministic keyword rules.",
    bullets: [
      "High priority keywords: damaged, broken, urgent, defective, twice charged",
      "Queues: billing, logistics, product, account, general",
      "Updates SupportMessage rows in place - safe to re-run",
    ],
  },
  {
    key: "recommend-agent",
    name: "Recommend Agent",
    tagline: "Co-purchase graph from real orders",
    description:
      "Aggregates which products are bought together across real orders and refreshes per-product recommendations used on the storefront product pages.",
    bullets: [
      "Counts product pairs inside the same non-cancelled order",
      "Top 3 co-purchases per product (2+ occurrences required)",
      "Storefront falls back to category best sellers when no pairs exist",
    ],
  },
  {
    key: "fraud-watch",
    name: "Fraud Watch",
    tagline: "Velocity and mismatch rules",
    description:
      "Watches order flow for burst velocity from a single email and shipping/billing address mismatches, then files deduped review flags.",
    bullets: [
      "5+ orders or 15+ units from one email within 48h flags order_velocity",
      "Shipping address different from billing address flags address_mismatch",
      "Creates FraudFlag rows for human review - never blocks orders",
    ],
  },
];

export function isValidAgent(key: string): boolean {
  return AGENTS.some((a) => a.key === key);
}

export async function runAgent(key: string): Promise<Record<string, unknown>> {
  switch (key) {
    case "pricing-agent":
      return runPricingAgent();
    case "restock-agent":
      return runRestockAgent();
    case "support-triage":
      return runSupportTriageAgent();
    case "recommend-agent":
      return runRecommendAgent();
    case "fraud-watch":
      return runFraudWatchAgent();
    default:
      throw new Error(`Unknown agent: ${key}`);
  }
}
