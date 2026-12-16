"use client";

import { useState } from "react";
import Link from "next/link";
import { MailSearch } from "lucide-react";
import { getJSON } from "@/lib/client";
import { formatDate, formatMoney } from "@/lib/format";
import type { OrderSummaryDTO } from "@/lib/types";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/field";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CenteredSpinner } from "@/components/ui/spinner";

export default function OrdersLookupPage() {
  const [email, setEmail] = useState("");
  const [orders, setOrders] = useState<OrderSummaryDTO[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runLookup() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getJSON<{ orders: OrderSummaryDTO[] }>(
        `/api/orders?email=${encodeURIComponent(email.trim())}`
      );
      setOrders(data.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed");
      setOrders(null);
    } finally {
      setLoading(false);
    }
  }

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    await runLookup();
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        My orders
      </h1>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Enter the email you used at checkout to list your orders. No account required.
      </p>

      <Card className="mt-6 p-6">
        <form onSubmit={lookup} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="email">Email address</Label>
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
          <Button type="submit" disabled={loading}>
            {loading ? "Looking up..." : "Find my orders"}
          </Button>
        </form>
        <p className="mt-3 text-[11px] text-zinc-400">
          Demo data: try ava.thompson@example.com or vanessa.rush@example.com
        </p>
      </Card>

      {loading ? <CenteredSpinner label="Looking up orders..." /> : null}

      {!loading && error ? (
        <div className="mt-6">
          <EmptyState
            icon={MailSearch}
            title="Lookup failed"
            description={error}
            action={
              <Button variant="outline" onClick={() => void runLookup()}>
                Retry
              </Button>
            }
          />
        </div>
      ) : null}

      {!loading && orders ? (
        orders.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={MailSearch}
              title="No orders for this email"
              description="Check the spelling or try the email you used at checkout."
              action={
                <Link href="/" className={buttonClasses("outline", "md")}>
                  Browse the store
                </Link>
              }
            />
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Card className="flex flex-wrap items-center gap-3 p-4 transition-shadow hover:shadow-md">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-sm font-bold tracking-wider text-zinc-900 dark:text-zinc-100">
                      {o.code}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDate(o.createdAt)} - {o.itemCount} item{o.itemCount === 1 ? "" : "s"}{" "}
                      - {o.shippingName}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatMoney(o.totalCents)}
                  </span>
                  <StatusBadge status={o.status} />
                  <Link
                    href={`/track/${o.code}`}
                    className={buttonClasses("outline", "sm")}
                  >
                    Track
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
