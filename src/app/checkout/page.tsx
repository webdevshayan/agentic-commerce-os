"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, PackageOpen, ShieldAlert, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { postJSON } from "@/lib/client";
import { formatMoney } from "@/lib/format";
import { cartSubtotalCents, useCartStore } from "@/lib/cart-store";
import type { CreateOrderResult } from "@/lib/types";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { ProductArt } from "@/components/product-art";
import { Spinner } from "@/components/ui/spinner";

export default function CheckoutPage() {
  const items = useCartStore((s) => s.items);
  const clear = useCartStore((s) => s.clear);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [sameBilling, setSameBilling] = useState(true);
  const [billingAddress, setBillingAddress] = useState("");
  const [placing, setPlacing] = useState(false);
  const [result, setResult] = useState<CreateOrderResult | null>(null);

  const subtotal = cartSubtotalCents(items);

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    if (placing) return;
    setPlacing(true);
    try {
      const created = await postJSON<CreateOrderResult>("/api/orders", {
        email,
        name,
        shippingAddress,
        billingAddress: sameBilling ? undefined : billingAddress,
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
      });
      setResult(created);
      clear();
      toast.success(`Order ${created.order.code} placed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not place the order");
    } finally {
      setPlacing(false);
    }
  }

  if (result) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Order placed
          </h1>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Keep this code to track your order status:
          </p>
          <p className="mt-3 inline-block rounded-xl bg-zinc-100 px-5 py-3 font-mono text-xl font-bold tracking-wider text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50">
            {result.order.code}
          </p>
          <p className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {formatMoney(result.order.totalCents)} - status: placed
          </p>
          {result.fraudFlagged ? (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left dark:border-amber-500/30 dark:bg-amber-500/10">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Your order was placed successfully and is undergoing a quick automated review
                before fulfillment. No action is needed.
              </p>
            </div>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={`/track/${result.order.code}`} className={buttonClasses("primary", "md")}>
              Track this order
            </Link>
            <Link href="/" className={buttonClasses("outline", "md")}>
              Continue shopping
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          description="Add a few products before heading to checkout."
          action={
            <Link href="/" className={buttonClasses("primary", "md")}>
              Browse the catalog
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Checkout
      </h1>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        No account needed - your email is only used for order lookup.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-3">
          <form onSubmit={placeOrder} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  autoComplete="name"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shipping">Shipping address</Label>
              <Textarea
                id="shipping"
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder={"Street and number\nCity, ZIP, Country"}
                rows={3}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={sameBilling}
                onChange={(e) => setSameBilling(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 dark:border-zinc-700"
              />
              Billing address is the same as shipping
            </label>
            {!sameBilling ? (
              <div className="space-y-1.5">
                <Label htmlFor="billing">Billing address</Label>
                <Textarea
                  id="billing"
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  placeholder={"Street and number\nCity, ZIP, Country"}
                  rows={3}
                  required
                />
              </div>
            ) : null}
            <Button type="submit" size="lg" className="w-full" disabled={placing}>
              {placing ? (
                <Spinner />
              ) : (
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              )}
              {placing ? "Placing order..." : `Place order - ${formatMoney(subtotal)}`}
            </Button>
            <p className="text-center text-[11px] text-zinc-400">
              Stock is validated server-side. Orders with unusual velocity are flagged for
              automated fraud review.
            </p>
          </form>
        </Card>

        <Card className="p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Order summary
          </h2>
          <ul className="mt-4 space-y-3">
            {items.map((i) => (
              <li key={i.productId} className="flex items-center gap-3">
                <ProductArt categorySlug={i.categorySlug} className="h-12 w-12 shrink-0" iconSize={18} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {i.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {i.qty} x {formatMoney(i.priceCents)}
                  </p>
                </div>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {formatMoney(i.priceCents * i.qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5 space-y-1.5 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
              <span>Subtotal</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
              <span>Shipping</span>
              <span>Free</span>
            </div>
            <div className="flex justify-between font-semibold text-zinc-900 dark:text-zinc-100">
              <span>Total</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-zinc-50 p-3 text-xs text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400">
            <PackageOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            Items ship from the local warehouse within 1-2 business days of payment.
          </div>
        </Card>
      </div>
    </div>
  );
}
