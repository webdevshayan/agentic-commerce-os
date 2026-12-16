"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PackageSearch, Plus, Search, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { getJSON } from "@/lib/client";
import { formatMoney } from "@/lib/format";
import { useCartStore } from "@/lib/cart-store";
import type { CategoryDTO, ProductDTO } from "@/lib/types";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CenteredSpinner } from "@/components/ui/spinner";
import { ProductArt } from "@/components/product-art";

const SORTS = [
  { value: "popular", label: "Most popular" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

function stockBadge(stock: number) {
  if (stock <= 0) return <Badge variant="rose">Out of stock</Badge>;
  if (stock <= 10) return <Badge variant="amber">Only {stock} left</Badge>;
  return <Badge variant="emerald">In stock</Badge>;
}

export default function CatalogPage() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("popular");
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const add = useCartStore((s) => s.add);
  const openCart = useCartStore((s) => s.open);

  useEffect(() => {
    getJSON<{ categories: CategoryDTO[] }>("/api/categories")
      .then((data) => setCategories(data.categories))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (category) params.set("category", category);
      params.set("sort", sort);
      setLoading(true);
      setError(null);
      getJSON<{ products: ProductDTO[] }>(`/api/products?${params.toString()}`)
        .then((data) => {
          if (!cancelled) setProducts(data.products);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, category, sort, reloadTick]);

  function addToCart(p: ProductDTO) {
    if (p.stock <= 0) {
      toast.error(`${p.name} is out of stock`, {
        description: "Nothing was added to your cart.",
      });
      return;
    }
    add({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      priceCents: p.priceCents,
      qty: 1,
      stock: p.stock,
      categorySlug: p.category.slug,
    });
    toast.success(`${p.name} added to cart`, {
      action: { label: "View cart", onClick: () => openCart() },
    });
  }

  const activeCategory = categories.find((c) => c.slug === category);
  const hasFilters = Boolean(q.trim() || category);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <section className="rounded-3xl border border-zinc-200 bg-white px-5 py-8 sm:px-10 sm:py-12 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
          Agentic storefront
        </p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-50">
          A small catalog, watched by a fleet of pricing, stock, fraud and support agents.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
          Real inventory, real order flows and live public stats - all running on a local
          database with zero external services.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/stats" className={buttonClasses("primary", "md")}>
            View public stats
          </Link>
          <Link href="/track" className={buttonClasses("outline", "md")}>
            Track an order
          </Link>
        </div>
      </section>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products..."
            aria-label="Search products"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-zinc-400 sm:hidden" aria-hidden="true" />
          <Select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort products"
            className="w-full sm:w-48"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scroll-slim" role="tablist" aria-label="Category filter">
        <button
          onClick={() => setCategory("")}
          className={`inline-flex shrink-0 items-center justify-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors max-sm:min-h-11 max-sm:px-4 ${
            category === ""
              ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
              : "border border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          }`}
        >
          All products
        </button>
        {categories.map((c) => (
          <button
            key={c.slug}
            onClick={() => setCategory(c.slug)}
            className={`inline-flex shrink-0 items-center justify-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors max-sm:min-h-11 max-sm:px-4 ${
              category === c.slug
                ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
                : "border border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            {c.name} ({c.productCount ?? 0})
          </button>
        ))}
      </div>

      {loading ? (
        <CenteredSpinner label="Loading catalog..." />
      ) : error ? (
        <EmptyState
          icon={PackageSearch}
          title="Could not load the catalog"
          description={error}
          action={
            <Button variant="outline" onClick={() => setReloadTick((t) => t + 1)}>
              Retry
            </Button>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={activeCategory ? `Nothing in ${activeCategory.name} matches` : "No products match your search"}
          description="Try a different search term or clear the filters."
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() => {
                  setQ("");
                  setCategory("");
                }}
              >
                Clear filters
              </Button>
            ) : (
              <p className="text-xs text-zinc-400">Run &quot;npm run db:seed&quot; to load demo data.</p>
            )
          }
        />
      ) : (
        <>
          <p className="mt-6 text-xs text-zinc-400">
            {products.length} product{products.length === 1 ? "" : "s"}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => (
              <Card key={p.id} className="flex flex-col overflow-hidden p-3 transition-shadow hover:shadow-md">
                <Link href={`/product/${p.slug}`} aria-label={p.name} className="block">
                  <ProductArt categorySlug={p.category.slug} className="aspect-[4/3] w-full" />
                </Link>
                <div className="mt-3 flex flex-1 flex-col">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                    {p.category.name}
                  </p>
                  <Link
                    href={`/product/${p.slug}`}
                    className="mt-1 line-clamp-2 text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    {p.name}
                  </Link>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatMoney(p.priceCents)}
                    </span>
                    {stockBadge(p.stock)}
                  </div>
                  <Button
                    className="mt-3 w-full"
                    size="sm"
                    disabled={p.stock <= 0}
                    onClick={() => addToCart(p)}
                    aria-label={`Add ${p.name} to cart`}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {p.stock <= 0 ? "Out of stock" : "Add to cart"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
