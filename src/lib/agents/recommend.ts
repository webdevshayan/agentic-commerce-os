import { db } from "../db";

/** productId -> (otherProductId -> times bought in the same order). */
export async function computeCoPurchaseCounts(): Promise<Map<string, Map<string, number>>> {
  const items = await db.orderItem.findMany({
    where: { order: { status: { not: "CANCELLED" } } },
    select: { orderId: true, productId: true },
  });

  const byOrder = new Map<string, Set<string>>();
  for (const item of items) {
    const set = byOrder.get(item.orderId) ?? new Set<string>();
    set.add(item.productId);
    byOrder.set(item.orderId, set);
  }

  const pairCounts = new Map<string, Map<string, number>>();
  for (const productIds of byOrder.values()) {
    const ids = Array.from(productIds);
    for (const a of ids) {
      let inner = pairCounts.get(a);
      if (!inner) {
        inner = new Map<string, number>();
        pairCounts.set(a, inner);
      }
      for (const b of ids) {
        if (a === b) continue;
        inner.set(b, (inner.get(b) ?? 0) + 1);
      }
    }
  }
  return pairCounts;
}

export async function recommendForProduct(
  productId: string,
  topN = 3,
  minCount = 2
): Promise<
  { id: string; name: string; slug: string; priceCents: number; categorySlug: string; coPurchaseCount: number }[]
> {
  const pairCounts = await computeCoPurchaseCounts();
  const counts = pairCounts.get(productId);
  if (!counts || counts.size === 0) return [];

  const sorted = Array.from(counts.entries())
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN);
  if (sorted.length === 0) return [];

  const products = await db.product.findMany({
    where: { id: { in: sorted.map(([id]) => id) }, active: true },
    include: { category: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  return sorted
    .filter(([id]) => byId.has(id))
    .map(([id, count]) => {
      const p = byId.get(id)!;
      return {
        id,
        name: p.name,
        slug: p.slug,
        priceCents: p.priceCents,
        categorySlug: p.category.slug,
        coPurchaseCount: count,
      };
    });
}

export async function runRecommendAgent() {
  const pairCounts = await computeCoPurchaseCounts();
  const products = await db.product.findMany({ where: { active: true }, include: { category: true } });

  // Aggregate unique pairs across the catalog for a readable output.
  const uniquePairs = new Map<string, { from: string; to: string; count: number }>();
  const perProduct: { product: string; recommendations: { name: string; count: number }[] }[] = [];

  const nameById = new Map(products.map((p) => [p.id, p.name]));

  for (const p of products) {
    const counts = pairCounts.get(p.id);
    if (!counts) continue;
    const top = Array.from(counts.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    if (top.length === 0) continue;
    perProduct.push({
      product: p.name,
      recommendations: top.map(([id, count]) => ({ name: nameById.get(id) ?? id, count })),
    });
    for (const [otherId, count] of top) {
      const key = [p.id, otherId].sort().join("::");
      const existing = uniquePairs.get(key);
      if (!existing || count > existing.count) {
        uniquePairs.set(key, { from: p.name, to: nameById.get(otherId) ?? otherId, count });
      }
    }
  }

  const topPairs = Array.from(uniquePairs.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    summary: `recommendations computed for ${perProduct.length}/${products.length} products from ${uniquePairs.size} co-purchase pairs`,
    evaluatedProducts: products.length,
    productsWithRecommendations: perProduct.length,
    topPairs,
    perProduct,
  };
}
