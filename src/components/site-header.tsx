"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Menu, ShoppingCart, ShieldAlert } from "lucide-react";
import { Button, buttonClasses } from "./ui/button";
import { Drawer } from "./ui/drawer";
import { ThemeToggle } from "./theme-toggle";
import { CartDrawer } from "./cart-drawer";
import { cartCount, useCartStore } from "@/lib/cart-store";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/", label: "Store" },
  { href: "/track", label: "Track order" },
  { href: "/orders", label: "My orders" },
  { href: "/stats", label: "Public stats" },
];

function NavLink({ href, label, onClick }: { href: string; label: string; onClick?: () => void }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
        active
          ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      )}
    >
      {label}
    </Link>
  );
}

export function SiteHeader() {
  const [navOpen, setNavOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const items = useCartStore((s) => s.items);
  const openCart = useCartStore((s) => s.open);

  useEffect(() => setMounted(true), []);
  const count = mounted ? cartCount(items) : 0;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/85 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/85">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Open navigation"
          onClick={() => setNavOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>

        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="hidden text-sm font-semibold tracking-tight text-zinc-900 sm:block dark:text-zinc-100">
            Agentic Commerce OS
          </span>
        </Link>

        <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {NAV_LINKS.map((l) => (
            <NavLink key={l.href} {...l} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Link
            href="/admin"
            className={cn(
              buttonClasses("outline", "sm"),
              "hidden items-center gap-1.5 sm:inline-flex"
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Internal
          </Link>
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}
            onClick={openCart}
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            {count > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold text-white">
                {count}
              </span>
            ) : null}
          </Button>
        </div>
      </div>

      <Drawer open={navOpen} onClose={() => setNavOpen(false)} side="left" title="Navigation">
        <nav className="flex flex-col p-4" aria-label="Mobile navigation">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setNavOpen(false)}
              className="rounded-lg px-3 py-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
              Internal
            </p>
            <Link
              href="/admin"
              onClick={() => setNavOpen(false)}
              className="rounded-lg px-3 py-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Admin dashboard
            </Link>
          </div>
        </nav>
      </Drawer>

      <CartDrawer />
    </header>
  );
}
