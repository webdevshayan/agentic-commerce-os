"use client";

import { useEffect, useState } from "react";
import { BarChart3, Boxes, DollarSign, Package, Users } from "lucide-react";
import { getJSON } from "@/lib/client";
import { formatMoney, formatMoneyShort } from "@/lib/format";
import type { StatsDTO } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CenteredSpinner } from "@/components/ui/spinner";
import { Sparkline } from "@/components/sparkline";
import { StatusBadge } from "@/components/ui/status-badge";

export default function StatsPage() {
  const [stats, setStats] = useState<StatsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    getJSON<StatsDTO>("/api/stats")
      .then(setStats)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [reloadTick]);

  if (loading) return <CenteredSpinner label="Computing live aggregates..." />;

  if (error || !stats) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={BarChart3}
          title="Stats unavailable"
          description={error ?? "Please try again."}
          action={
            <Button variant="outline" onClick={() => setReloadTick((t) => t + 1)}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const { totals, bestSellers, daily } = stats;
  const sparkPoints = daily.map((d) => ({
    label: d.label,
    value: d.orders,
    title: `${d.label}: ${d.orders} order${d.orders === 1 ? "" : "s"}, ${formatMoney(d.revenueCents)}`,
  }));
  const last7 = daily.slice(-7);
  const maxUnits = Math.max(...bestSellers.map((b) => b.units), 1);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            Public dashboard
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
            Store stats
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Every number below is a live aggregate computed from the database - nothing is hardcoded.
          </p>
        </div>
        <p className="text-xs text-zinc-400">
          Generated {new Date(stats.generatedAt).toLocaleTimeString("en-US")}
        </p>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Total orders"
          value={totals.orders.toLocaleString("en-US")}
          sub={`${totals.cancelledOrders} cancelled`}
          icon={Package}
        />
        <StatCard
          label="Total revenue"
          value={formatMoneyShort(totals.revenueCents)}
          sub={formatMoney(totals.revenueCents)}
          icon={DollarSign}
        />
        <StatCard
          label="Units sold"
          value={totals.unitsSold.toLocaleString("en-US")}
          sub="across all non-cancelled orders"
          icon={Boxes}
        />
        <StatCard
          label="Catalog size"
          value={`${totals.catalogSize} products`}
          sub={`${totals.customerCount} registered customers`}
          icon={Users}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Orders per day</CardTitle>
            <CardDescription>Last 30 days - hover a bar for details</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto scroll-slim">
              <Sparkline points={sparkPoints} className="min-w-[280px]" />
            </div>
            <div className="mt-4 overflow-x-auto scroll-slim rounded-xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full min-w-[420px] text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                    <th className="px-3 py-2 font-medium">Day</th>
                    <th className="px-3 py-2 font-medium">Orders</th>
                    <th className="px-3 py-2 font-medium">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {last7.map((d) => (
                    <tr key={d.date} className="text-zinc-700 dark:text-zinc-300">
                      <td className="px-3 py-2">{d.label}</td>
                      <td className="px-3 py-2">{d.orders}</td>
                      <td className="px-3 py-2">{formatMoney(d.revenueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Best sellers</CardTitle>
            <CardDescription>Top 8 products by units sold (all time)</CardDescription>
          </CardHeader>
          <CardContent>
            {bestSellers.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                No sales yet - run the seed script to load demo orders.
              </p>
            ) : (
              <ol className="space-y-3">
                {bestSellers.map((b, idx) => (
                  <li key={b.productId}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-5 text-xs font-semibold text-zinc-400">{idx + 1}</span>
                        <a
                          href={`/product/${b.slug}`}
                          className="truncate font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                        >
                          {b.name}
                        </a>
                      </span>
                      <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                        {b.units} units - {formatMoney(b.revenueCents)}
                      </span>
                    </div>
                    <div className="mt-1.5 ml-7 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-1.5 rounded-full bg-emerald-500/80 dark:bg-emerald-400/70"
                        style={{ width: `${(b.units / maxUnits) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status="PAID" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Revenue excludes cancelled orders. This dashboard is public - internal staff metrics
            live in the admin section at /admin.
          </p>
        </div>
      </Card>
    </div>
  );
}
