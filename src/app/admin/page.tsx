"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  CalendarDays,
  DollarSign,
  ListOrdered,
  Package,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { getJSON, postJSON } from "@/lib/client";
import { formatMoney, formatMoneyShort, timeAgo } from "@/lib/format";
import type { AdminOverviewDTO, AgentRunDTO } from "@/lib/types";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { CenteredSpinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";

function runSummary(run: AgentRunDTO): string {
  try {
    const parsed = JSON.parse(run.output) as { summary?: string };
    return parsed.summary ?? "Completed";
  } catch {
    return "Completed";
  }
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    getJSON<AdminOverviewDTO>("/api/admin/overview")
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function triggerAgent(agent: string) {
    setRunning(agent);
    try {
      const res = await postJSON<{ run: AgentRunDTO }>("/api/agent/run", { agent });
      toast.success(`${agent}: ${runSummary(res.run)}`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Agent run failed");
    } finally {
      setRunning(null);
    }
  }

  if (loading) return <CenteredSpinner label="Loading internal overview..." />;

  if (error || !data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Overview unavailable"
        description={error ?? "Please try again."}
        action={<Button onClick={load}>Retry</Button>}
      />
    );
  }

  const statusChips = ["PLACED", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Revenue today"
          value={formatMoneyShort(data.revenue.todayCents)}
          sub={`${data.revenue.ordersToday} orders today`}
          icon={DollarSign}
        />
        <StatCard
          label="Revenue 7 days"
          value={formatMoneyShort(data.revenue.weekCents)}
          sub="non-cancelled orders"
          icon={TrendingUp}
        />
        <StatCard
          label="Revenue 30 days"
          value={formatMoneyShort(data.revenue.monthCents)}
          sub="non-cancelled orders"
          icon={CalendarDays}
        />
        <StatCard
          label="Orders all time"
          value={data.revenue.ordersTotal.toLocaleString("en-US")}
          sub="incl. cancelled"
          icon={ListOrdered}
        />
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
            Orders by status
          </p>
          {statusChips.map((s) => (
            <span key={s} className="flex items-center gap-2">
              <StatusBadge status={s} />
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {data.byStatus[s] ?? 0}
              </span>
            </span>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Low-stock alerts</CardTitle>
              <CardDescription>
                At or below reorder point (avg daily sales x lead time + safety buffer)
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={running === "restock-agent"}
              onClick={() => triggerAgent("restock-agent")}
            >
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              {running === "restock-agent" ? "Running..." : "Run restock agent"}
            </Button>
          </CardHeader>
          <CardContent>
            {data.lowStock.length === 0 ? (
              <p className="py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
                All products are above their reorder points.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.lowStock.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3 py-2 dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/product/${p.slug}`}
                        className="line-clamp-1 text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                      >
                        {p.name}
                      </Link>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        reorder at {p.reorderPoint} - sold {p.units14d} units in 14d
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-1 text-xs font-semibold ${
                        p.stock === 0
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                      }`}
                    >
                      {p.stock} in stock
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{data.openRestockTasks} open restock task(s)</span>
              <span>{data.openFraudFlags} open fraud flag(s)</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Latest agent actions</CardTitle>
              <CardDescription>Every run is logged in the AgentRun table</CardDescription>
            </div>
            <Link href="/admin/agents" className={buttonClasses("outline", "sm")}>
              Open agents
            </Link>
          </CardHeader>
          <CardContent>
            {data.latestRuns.length === 0 ? (
              <p className="py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
                No agent runs yet - trigger one from the Agents page.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.latestRuns.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-start gap-3 rounded-xl border border-zinc-200 px-3 py-2 dark:border-zinc-800"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                      <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {r.agent}
                        </span>
                        <span className="ml-2 text-zinc-400">{timeAgo(r.createdAt)}</span>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                        {runSummary(r)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between">
          <div>
            <CardTitle>Recent orders</CardTitle>
            <CardDescription>Newest six orders across the store</CardDescription>
          </div>
          <Link href="/admin/orders" className={buttonClasses("outline", "sm")}>
            Manage orders
          </Link>
        </CardHeader>
        <CardContent>
          {data.recentOrders.length === 0 ? (
            <p className="py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No orders yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {data.recentOrders.map((o) => (
                <li
                  key={o.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 px-3 py-2 dark:border-zinc-800"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-mono font-bold tracking-wide text-zinc-900 dark:text-zinc-100">
                        {o.code}
                      </span>
                      <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">
                        {o.customerName} - {o.itemCount} item{o.itemCount === 1 ? "" : "s"} -{" "}
                        {timeAgo(o.createdAt)}
                      </span>
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatMoney(o.totalCents)}
                  </span>
                  <StatusBadge status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Need the full run log, support inbox or fraud review queue? They live on the{" "}
            <Link href="/admin/agents" className="font-medium underline">
              Agents page
            </Link>
            .
          </p>
        </div>
      </Card>
    </div>
  );
}
