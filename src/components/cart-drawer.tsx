"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Drawer } from "./ui/drawer";
import { buttonClasses } from "./ui/button";
import { ProductArt } from "./product-art";
import { cartSubtotalCents, useCartStore } from "@/lib/cart-store";
import { formatMoney } from "@/lib/format";

export function CartDrawer() {
  const isOpen = useCartStore((s) => s.isOpen);
  const close = useCartStore((s) => s.close);
  const items = useCartStore((s) => s.items);
  const setQty = useCartStore((s) => s.setQty);
  const remove = useCartStore((s) => s.remove);

  const subtotal = cartSubtotalCents(items);

  return (
    <Drawer open={isOpen} onClose={close} side="right" title="Your cart">
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Your cart is empty</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Browse the store and add something you like.
          </p>
          <Link href="/" onClick={close} className={buttonClasses("primary", "md")}>
            Continue shopping
          </Link>
        </div>
      ) : (
        <div className="flex h-full flex-col">
          <ul className="flex-1 divide-y divide-zinc-200 dark:divide-zinc-800">
            {items.map((item) => (
              <li key={item.productId} className="flex gap-3 p-4">
                <ProductArt categorySlug={item.categorySlug} className="h-16 w-16 shrink-0" iconSize={22} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/product/${item.slug}`}
                      onClick={close}
                      className="line-clamp-1 text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      {item.name}
                    </Link>
                    <button
                      aria-label={`Remove ${item.name} from cart`}
                      onClick={() => remove(item.productId)}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {formatMoney(item.priceCents)} each
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button
                        aria-label="Decrease quantity"
                        onClick={() => setQty(item.productId, item.qty - 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {item.qty}
                      </span>
                      <button
                        aria-label="Increase quantity"
                        disabled={item.qty >= item.stock}
                        onClick={() => setQty(item.productId, item.qty + 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-300 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatMoney(item.priceCents * item.qty)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">Subtotal</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {formatMoney(subtotal)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              Stock is validated and reserved when you place the order.
            </p>
            <Link
              href="/checkout"
              onClick={close}
              className={buttonClasses("primary", "lg", "mt-3 w-full")}
            >
              Checkout
            </Link>
          </div>
        </div>
      )}
    </Drawer>
  );
}
