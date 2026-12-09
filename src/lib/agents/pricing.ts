import { db } from "../db";
import { unitsByProductSince } from "./shared";

const VOLUME_WINDOW_DAYS = 14;
const MIN_MARGIN_PCT = 18;
const MAX_MARGIN_PCT = 55;
const HIGH_VELOCITY_UNITS = 5;

export async function runPricingAgent() {
  const products = await db.product.findMany({ where: { active: true } });
  const units = await unitsByProductSince(VOLUME_WINDOW_DAYS);

  const suggestions: {
    productId: string;
    name: string;
    slug: string;
    action: "raise" | "discount";
    currentPriceCents: number;
    suggestedPriceCents: number;
    marginPct: number;
    units14d: number;
    reason: string;
  }[] = [];

  for (const p of products) {
    const units14d = units.get(p.id) ?? 0;
    const marginPct =
      p.priceCents > 0 ? ((p.priceCents - p.costCents) / p.priceCents) * 100 : 0;

    if (marginPct < MIN_MARGIN_PCT && units14d >= HIGH_VELOCITY_UNITS) {
      suggestions.push({
        productId: p.id,
        name: p.name,
        slug: p.slug,
        action: "raise",
        currentPriceCents: p.priceCents,
        suggestedPriceCents: Math.round(p.priceCents * 1.1),
        marginPct: Math.round(marginPct * 10) / 10,
        units14d,
        reason: `Margin ${marginPct.toFixed(1)}% is below the ${MIN_MARGIN_PCT}% guardrail while selling ${units14d} units in ${VOLUME_WINDOW_DAYS} days`,
      });
    } else if (marginPct > MAX_MARGIN_PCT && units14d <= 1) {
      suggestions.push({
        productId: p.id,
        name: p.name,
        slug: p.slug,
        action: "discount",
        currentPriceCents: p.priceCents,
        suggestedPriceCents: Math.round(p.priceCents * 0.92),
        marginPct: Math.round(marginPct * 10) / 10,
        units14d,
        reason: `Margin ${marginPct.toFixed(1)}% exceeds ${MAX_MARGIN_PCT}% with only ${units14d} unit(s) sold in ${VOLUME_WINDOW_DAYS} days - downward price test`,
      });
    }
  }

  return {
    summary: `${suggestions.length} price suggestion(s) from ${products.length} products reviewed`,
    evaluated: products.length,
    guardrails: {
      minMarginPct: MIN_MARGIN_PCT,
      maxMarginPct: MAX_MARGIN_PCT,
      highVelocityUnits: HIGH_VELOCITY_UNITS,
      windowDays: VOLUME_WINDOW_DAYS,
    },
    suggestions,
  };
}
