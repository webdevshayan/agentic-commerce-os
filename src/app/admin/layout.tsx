"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAdminToken, setAdminToken } from "@/lib/client";

const TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/agents", label: "Agents" },
];

function AdminTokenGate() {
  const [token, setToken] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setToken(getAdminToken());
  }, []);

  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <div className="flex flex-col gap-2 text-xs text-amber-800 dark:text-amber-300 sm:flex-row sm:items-center">
        <p>
          <span className="font-semibold">Internal dashboard - token-gated.</span>{" "}
          The admin API answers 503 until the server runs with{" "}
          <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">ADMIN_TOKEN</code>
          -set; send it here once to unlock every screen on this browser.
        </p>
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            setAdminToken(token);
            setSaved(true);
            window.setTimeout(() => setSaved(false), 1500);
            window.location.reload();
          }}
        >
          <KeyRound className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="admin token"
            autoComplete="off"
            aria-label="Admin token"
            className="w-40 rounded-md border border-amber-300 bg-white px-2 py-1 text-xs text-zinc-900 outline-none focus:border-amber-500 dark:border-amber-500/40 dark:bg-zinc-900 dark:text-zinc-50"
          />
          <button
            type="submit"
            className="rounded-md bg-amber-600 px-2 py-1 text-xs font-medium text-white hover:bg-amber-700"
          >
            {saved ? "Saved" : "Unlock"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <AdminTokenGate />

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Operations
        </h1>
        <nav className="flex gap-1 overflow-x-auto pb-1 scroll-slim" aria-label="Admin sections">
          {TABS.map((t) => {
            const active =
              t.href === "/admin" ? pathname === "/admin" : pathname.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6">{children}</div>
    </div>
  );
}
