import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const params = new URL(req.url).searchParams;
    const q = params.get("q")?.trim() ?? "";
    const category = params.get("category")?.trim() ?? "";
    const sort = params.get("sort")?.trim() ?? "popular";

    const where: Prisma.ProductWhereInput = {
      active: true,
      ...(category ? { category: { is: { slug: category } } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { description: { contains: q } },
            ],
          }
        : {}),
    };

    const products = await db.product.findMany({
      where,
      include: { category: true },
      orderBy: sort === "newest" ? { createdAt: "desc" } : { name: "asc" },
    });

    const unitRows = await db.orderItem.groupBy({
      by: ["productId"],
      _sum: { qty: true },
      where: { order: { status: { not: "CANCELLED" } } },
    });
    const unitMap = new Map(unitRows.map((r) => [r.productId, r._sum.qty ?? 0]));

    let result = products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      priceCents: p.priceCents,
      stock: p.stock,
      unitsSold: unitMap.get(p.id) ?? 0,
      createdAt: p.createdAt.toISOString(),
      category: { id: p.category.id, name: p.category.name, slug: p.category.slug },
    }));

    if (sort === "popular") {
      result = result.sort((a, b) => b.unitsSold - a.unitsSold || a.name.localeCompare(b.name));
    } else if (sort === "price-asc") {
      result = result.sort((a, b) => a.priceCents - b.priceCents);
    } else if (sort === "price-desc") {
      result = result.sort((a, b) => b.priceCents - a.priceCents);
    }

    return NextResponse.json({ products: result });
  } catch (err) {
    return errorResponse(err);
  }
}
