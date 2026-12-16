import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { badRequest, errorResponse, isUniqueViolation } from "@/lib/api-helpers";
import { slugify, uniqueProductSlug as uniqueSlug } from "@/lib/slug";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/** GET /api/admin/products - full catalog including inactive products. */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const products = await db.product.findMany({
      include: { category: true },
      orderBy: { createdAt: "desc" },
    });
    const unitRows = await db.orderItem.groupBy({
      by: ["productId"],
      _sum: { qty: true },
      where: { order: { status: { not: "CANCELLED" } } },
    });
    const unitMap = new Map(unitRows.map((r) => [r.productId, r._sum.qty ?? 0]));

    return NextResponse.json({
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        priceCents: p.priceCents,
        costCents: p.costCents,
        stock: p.stock,
        leadTimeDays: p.leadTimeDays,
        active: p.active,
        unitsSold: unitMap.get(p.id) ?? 0,
        category: { id: p.category.id, name: p.category.name, slug: p.category.slug },
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/admin/products - create a product. */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as {
      name?: string;
      description?: string;
      categoryId?: string;
      priceCents?: number;
      costCents?: number;
      stock?: number;
      leadTimeDays?: number;
      active?: boolean;
    } | null;

    if (!body) throw badRequest("Invalid JSON body");
    const name = body.name?.trim() ?? "";
    if (!name) throw badRequest("Product name is required");
    if (!body.categoryId) throw badRequest("Category is required");

    const category = await db.category.findUnique({ where: { id: body.categoryId } });
    if (!category) throw badRequest("Unknown category");

    const priceCents = Math.round(Number(body.priceCents ?? 0));
    const costCents = Math.round(Number(body.costCents ?? 0));
    const stock = Math.floor(Number(body.stock ?? 0));
    const leadTimeDays = Math.max(1, Math.floor(Number(body.leadTimeDays ?? 7)));
    if (!Number.isFinite(priceCents) || priceCents <= 0) throw badRequest("Price must be a positive number");
    if (!Number.isFinite(costCents) || costCents < 0) throw badRequest("Cost must be zero or positive");
    if (!Number.isFinite(stock) || stock < 0) throw badRequest("Stock must be zero or positive");

    const product = await db.product.create({
      data: {
        name,
        slug: await uniqueSlug(slugify(name)),
        description: body.description?.trim() || null,
        categoryId: category.id,
        priceCents,
        costCents,
        stock,
        leadTimeDays,
        active: body.active ?? true,
      },
      include: { category: true },
    }).catch((err) => {
      if (isUniqueViolation(err)) throw badRequest("A product with that slug already exists");
      throw err;
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
