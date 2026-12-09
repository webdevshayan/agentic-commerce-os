"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, PackageX, Plus, Minus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { getJSON } from "@/lib/client";
import { formatMoney } from "@/lib/format";
import { useCartStore } from "@/lib/cart-store";
import type { ProductDetailDTO } from "@/lib/types";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CenteredSpinner } from "@/components/ui/spinner";
import { ProductArt } from "@/components/product-art";

function stockBadge(stock: number) {
  if (stock <= 0) return <Badge variant="rose">Out of stock</Badge>;
  if (stock <= 10) return <Badge variant="amber">Only {stock} left</Badge>;
  return <Badge variant="emerald">In stock</Badge>;
}

export default function ProductPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";
  const [data, setData] = useState<ProductDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [qty, setQty] = useState(1);
  const add = useCartStore((s) => s.add);
  const openCart = useCartStore((s) => s.open);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);
    setFetchError(null);
    getJSON<ProductDetailDTO>(`/api/products/${slug}`)
      .then((d) => {
        setData(d);
        setQty(1);
      })
      .catch((err: Error) => {
        if (err.message.includes("404") || err.message.toLowerCase().includes("not found")) {
          setNotFound(true);
        } else {
          setFetchError(err.message);
        }
      })
      .finally(() => setLoading(false));
  }, [slug, reloadTick]);

  if (loading) return <CenteredSpinner label="Loading product..." />;

  if (fetchError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={PackageX}
          title="Could not load this product"
          description={fetchError}
          action={
            <Button variant="outline" onClick={() => setReloadTick((t) => t + 1)}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={PackageX}
          title="Product not found"
          description="This product may have been removed or renamed."
          action={
            <Link href="/" className={buttonClasses("primary", "md")}>
              Back to the store
            </Link>
          }
        />
      </div>
    );
  }

  const { product, recommendations } = data;
  const maxQty = Math.min(product.stock, 10);

  function addToCart() {
    if (product.stock <= 0) {
      toast.error(`${product.name} is out of stock`, {
        description: "Nothing was added to your cart.",
      });
      return;
    }
    add({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      priceCents: product.priceCents,
      qty,
      stock: product.stock,
      categorySlug: product.category.slug,
    });
    toast.success(`${product.name} added to cart`, {
      action: { label: "View cart", onClick: () => openCart() },
    });
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 max-sm:min-h-11"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to catalog
      </Link>

      <div className="mt-4 grid gap-6 md:grid-cols-2 lg:gap-10">
        <ProductArt
          categorySlug={product.category.slug}
          className="aspect-square w-full"
          iconSize={96}
        />

        <div>
          <div className="flex items-center gap-2">
            <Link
              href={`/?category=${product.category.slug}`}
              className="text-xs font-semibold uppercase tracking-widest text-emerald-600 hover:underline dark:text-emerald-400"
            >
              {product.category.name}
            </Link>
            {stockBadge(product.stock)}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
            {product.name}
          </h1>
          <p className="mt-3 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {formatMoney(product.priceCents)}
          </p>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {product.description}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex items-center" aria-label="Quantity selector">
              <Button
                variant="outline"
                size="icon"
                aria-label="Decrease quantity"
                disabled={qty <= 1}
                onClick={() => setQty((v) => Math.max(1, v - 1))}
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </Button>
              <span className="w-12 text-center text-sm font-semibold text-zinc-900 dark:text-zinc-100" aria-live="polite">
                {qty}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Increase quantity"
                disabled={product.stock <= 0 || qty >= maxQty}
                onClick={() => setQty((v) => Math.min(maxQty, v + 1))}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <Button
              size="lg"
              className="flex-1 sm:flex-none sm:px-8"
              disabled={product.stock <= 0}
              onClick={addToCart}
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              {product.stock <= 0 ? "Out of stock" : "Add to cart"}
            </Button>
          </div>
          <p className="mt-3 text-xs text-zinc-400">
            Free returns within 30 days. Stock is reserved the moment you place the order.
          </p>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {recommendations.some((r) => r.coPurchaseCount > 0)
            ? "Frequently bought together"
            : "Popular in this category"}
        </h2>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {recommendations.some((r) => r.coPurchaseCount > 0)
            ? "Computed live from real co-purchase patterns across all orders."
            : "Best sellers from the same category, ranked by units sold."}
        </p>
        {recommendations.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
            No recommendations yet - run the Recommend agent from the internal dashboard to compute
            co-purchases.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {recommendations.map((r) => (
              <Link
                key={r.id}
                href={`/product/${r.slug}`}
                className="group rounded-2xl border border-zinc-200 bg-white p-3 transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
              >
                <ProductArt categorySlug={r.categorySlug} className="aspect-[4/3] w-full" />
                <p className="mt-2 line-clamp-1 text-sm font-medium text-zinc-900 group-hover:underline dark:text-zinc-100">
                  {r.name}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {formatMoney(r.priceCents)}
                  {r.coPurchaseCount > 0
                    ? ` - bought together ${r.coPurchaseCount}x`
                    : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
