import Link from "next/link";
import { Bot } from "lucide-react";

const GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Store",
    links: [
      { href: "/", label: "Catalog" },
      { href: "/checkout", label: "Checkout" },
    ],
  },
  {
    title: "Orders",
    links: [
      { href: "/track", label: "Track an order" },
      { href: "/orders", label: "Look up my orders" },
      { href: "/stats", label: "Public stats" },
    ],
  },
  {
    title: "Internal (no auth, MVP)",
    links: [
      { href: "/admin", label: "Overview" },
      { href: "/admin/products", label: "Products" },
      { href: "/admin/orders", label: "Orders" },
      { href: "/admin/customers", label: "Customers" },
      { href: "/admin/agents", label: "Agents" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900">
                <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                Agentic Commerce OS
              </span>
            </div>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              A fully agentic e-commerce platform: storefront, public stats and internal
              dashboards, all powered by deterministic agents on a local SQLite database.
            </p>
          </div>
          {GROUPS.map((group) => (
            <div key={group.title}>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                {group.title}
              </p>
              <ul className="mt-3 space-y-2">
                {group.links.map((l) => (
                  <li key={l.href + l.label}>
                    <Link
                      href={l.href}
                      className="text-xs text-zinc-600 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-100"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-col gap-2 border-t border-zinc-200 pt-6 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
          <p className="text-xs text-zinc-400">
            &copy; {new Date().getFullYear()} Agentic Commerce OS - internal MVP.
          </p>
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Internal dashboards ship without authentication in this MVP - do not expose publicly.
          </p>
        </div>
      </div>
    </footer>
  );
}
