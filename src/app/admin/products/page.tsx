"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PackageSearch, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteJSON, getJSON, patchJSON, postJSON } from "@/lib/client";
import { formatMoney, marginPercent } from "@/lib/format";
import type { AdminProductRow, CategoryDTO } from "@/lib/types";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { Dialog } from "@/components/ui/dialog";
import { CenteredSpinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

interface ProductForm {
  name: string;
  description: string;
  categoryId: string;
  price: string;
  cost: string;
  stock: string;
  leadTimeDays: string;
  active: boolean;
}

const EMPTY_FORM: ProductForm = {
  name: "",
  description: "",
  categoryId: "",
  price: "",
  cost: "",
  stock: "0",
  leadTimeDays: "7",
  active: true,
};

function dollarsToCents(value: string): number | null {
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function ActiveToggle({
  active,
  onChange,
  disabled,
}: {
  active: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={active ? "Product is active" : "Product is inactive"}
      disabled={disabled}
      onClick={() => onChange(!active)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50",
        active ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
          active ? "left-4.5" : "left-0.5"
        )}
      />
    </button>
  );
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminProductRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(() => {
    getJSON<{ products: AdminProductRow[] }>("/api/admin/products")
      .then((d) => setProducts(d.products))
      .catch((err: Error) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    getJSON<{ categories: CategoryDTO[] }>("/api/categories")
      .then((d) => setCategories(d.categories))
      .catch(() => undefined);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.name.toLowerCase().includes(q)
    );
  }, [products, query]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id ?? "" });
    setDialogOpen(true);
  }

  function openEdit(p: AdminProductRow) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      description: p.description ?? "",
      categoryId: p.category.id,
      price: (p.priceCents / 100).toFixed(2),
      cost: (p.costCents / 100).toFixed(2),
      stock: String(p.stock),
      leadTimeDays: String(p.leadTimeDays),
      active: p.active,
    });
    setDialogOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const priceCents = dollarsToCents(form.price);
    const costCents = dollarsToCents(form.cost);
    const stock = Number.parseInt(form.stock, 10);
    const leadTimeDays = Number.parseInt(form.leadTimeDays, 10);

    if (!form.name.trim()) return void toast.error("Name is required");
    if (priceCents === null || priceCents <= 0) return void toast.error("Price must be a positive number");
    if (costCents === null) return void toast.error("Cost must be zero or positive");
    if (!Number.isFinite(stock) || stock < 0) return void toast.error("Stock must be zero or positive");
    if (!form.categoryId) return void toast.error("Pick a category");

    setSaving(true);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      categoryId: form.categoryId,
      priceCents,
      costCents,
      stock,
      leadTimeDays: Number.isFinite(leadTimeDays) && leadTimeDays > 0 ? leadTimeDays : 7,
      active: form.active,
    };
    try {
      if (editingId) {
        await patchJSON(`/api/admin/products/${editingId}`, payload);
        toast.success("Product updated");
      } else {
        await postJSON("/api/admin/products", payload);
        toast.success("Product created");
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: AdminProductRow, active: boolean) {
    setTogglingId(p.id);
    try {
      await patchJSON(`/api/admin/products/${p.id}`, { active });
      setProducts((rows) => rows.map((r) => (r.id === p.id ? { ...r, active } : r)));
      toast.success(active ? `${p.name} activated` : `${p.name} deactivated`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteJSON(`/api/admin/products/${deleteTarget.id}`);
      toast.success(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <CenteredSpinner label="Loading products..." />;

  const rowsBody = (
    <>
      {filtered.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No products found"
          description={query ? "Try a different search term." : "Create your first product."}
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New product
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-zinc-200 sm:block dark:border-zinc-800">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
                  <th className="px-4 py-3 text-right font-medium">Cost</th>
                  <th className="px-4 py-3 text-right font-medium">Margin</th>
                  <th className="px-4 py-3 text-right font-medium">Stock</th>
                  <th className="px-4 py-3 text-right font-medium">Sold</th>
                  <th className="px-4 py-3 font-medium">Active</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <td className="max-w-[220px] px-4 py-3">
                      <Link
                        href={`/product/${p.slug}`}
                        className="line-clamp-1 font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                      >
                        {p.name}
                      </Link>
                      <p className="text-xs text-zinc-400">/{p.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{p.category.name}</td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-900 dark:text-zinc-100">
                      {formatMoney(p.priceCents)}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-600 dark:text-zinc-400">
                      {formatMoney(p.costCents)}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-600 dark:text-zinc-400">
                      {marginPercent(p.priceCents, p.costCents).toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={cn(
                          "font-medium",
                          p.stock === 0
                            ? "text-rose-600 dark:text-rose-400"
                            : p.stock <= 10
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-zinc-900 dark:text-zinc-100"
                        )}
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-600 dark:text-zinc-400">
                      {p.unitsSold ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <ActiveToggle
                        active={p.active}
                        disabled={togglingId === p.id}
                        onChange={(v) => toggleActive(p, v)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => openEdit(p)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${p.name}`}
                          className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                          onClick={() => setDeleteTarget(p)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-3 sm:hidden">
            {filtered.map((p) => (
              <li key={p.id}>
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="line-clamp-1 font-medium text-zinc-900 dark:text-zinc-100">{p.name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {p.category.name} - sold {p.unitsSold ?? 0}
                      </p>
                    </div>
                    <ActiveToggle
                      active={p.active}
                      disabled={togglingId === p.id}
                      onChange={(v) => toggleActive(p, v)}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-zinc-400">Price</p>
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">{formatMoney(p.priceCents)}</p>
                    </div>
                    <div>
                      <p className="text-zinc-400">Cost</p>
                      <p className="text-zinc-700 dark:text-zinc-300">{formatMoney(p.costCents)}</p>
                    </div>
                    <div>
                      <p className="text-zinc-400">Stock</p>
                      <p
                        className={cn(
                          "font-semibold",
                          p.stock <= 10 ? "text-amber-600 dark:text-amber-400" : "text-zinc-900 dark:text-zinc-100"
                        )}
                      >
                        {p.stock}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(p)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-rose-600 dark:text-rose-400"
                      onClick={() => setDeleteTarget(p)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter products..."
            aria-label="Filter products"
            className="pl-9"
          />
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New product
        </Button>
      </div>

      {rowsBody}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingId ? "Edit product" : "New product"}
        description="Slug is generated from the name automatically. Money fields are in dollars."
      >
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Name</Label>
            <Input
              id="p-name"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Volt 65W GaN Charger"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-desc">Description</Label>
            <Textarea
              id="p-desc"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Short marketing copy shown on the product page"
              rows={3}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-category">Category</Label>
              <Select
                id="p-category"
                value={form.categoryId}
                onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                required
              >
                <option value="" disabled>
                  Select...
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-stock">Stock (units)</Label>
              <Input
                id="p-stock"
                type="number"
                min="0"
                value={form.stock}
                onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-price">Price ($)</Label>
              <Input
                id="p-price"
                type="number"
                step="0.01"
                min="0.01"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                placeholder="42.00"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-cost">Cost ($)</Label>
              <Input
                id="p-cost"
                type="number"
                step="0.01"
                min="0"
                value={form.cost}
                onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                placeholder="16.00"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-lead">Lead time (days)</Label>
              <Input
                id="p-lead"
                type="number"
                min="1"
                value={form.leadTimeDays}
                onChange={(e) => setForm((f) => ({ ...f, leadTimeDays: e.target.value }))}
              />
            </div>
            <label className="flex items-end gap-2 pb-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 dark:border-zinc-700"
              />
              Active in store
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save changes" : "Create product"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete product"
        description="Products with order history cannot be deleted - deactivate them instead."
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Are you sure you want to delete{" "}
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {deleteTarget?.name}
          </span>
          ? This cannot be undone.
        </p>
      </Dialog>

      <p className="text-xs text-zinc-400">
        {products.length} product{products.length === 1 ? "" : "s"} total - {filtered.length} shown.{" "}
        <Link href="/admin/agents" className="underline">
          Pricing and restock agents
        </Link>{" "}
        read cost, price and lead time from this catalog.
      </p>
    </div>
  );
}
