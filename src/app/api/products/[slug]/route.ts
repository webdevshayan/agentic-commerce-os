import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse, notFound } from "@/lib/api-helpers";
import { recommendForProduct } from "@/lib/agents/recommend";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const product = await db.product.findUnique({
      where: { slug },
      include: { category: true },
    });

    if (!product || !product.active) {
      throw notFound("Product not found");
    }

    let recommendations = await recommendForProduct(product.id);
    if (recommendations.length === 0) {
      // Fallback: best sellers from the same category.
      const siblings = await db.product.findMany({
        where: { categoryId: product.categoryId, active: true, id: { not: product.id } },
        include: { category: true },
        take: 6,
      });
      const unitRows = siblings.length
        ? await db.orderItem.groupBy({
            by: ["productId"],
            _sum: { qty: true },
            where: { productId: { in: siblings.map((s) => s.id) }, order: { status: { not: "CANCELLED" } } },
          })
        : [];
      const unitMap = new Map(unitRows.map((r) => [r.productId, r._sum.qty ?? 0]));
      recommendations = siblings
        .map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          priceCents: s.priceCents,
          categorySlug: s.category.slug,
          coPurchaseCount: 0,
          unitsSold: unitMap.get(s.id) ?? 0,
        }))
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 3)
        .map(({ unitsSold: _unitsSold, ...rest }) => rest);
    }

    return NextResponse.json({
      product: {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        priceCents: product.priceCents,
        stock: product.stock,
        category: {
          id: product.category.id,
          name: product.category.name,
          slug: product.category.slug,
        },
      },
      recommendations,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
