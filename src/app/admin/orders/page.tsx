"use client";

import { useCallback, useEffect, useState } from "react";
import { ListOrdered } from "lucide-react";
import { toast } from "sonner";
import { getJSON, patchJSON } from "@/lib/client";
import { formatMoney, formatDateTime } from "@/lib/format";
import { nextTransitions, ORDER_STATUSES, TRANSITION_NOTES, type OrderStatus } from "@/lib/transitions";
import type { AdminOrderRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { CenteredSpinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";

export default function AdminOrdersPage() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [orders, setOrders] = useState<AdminOrderRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);

  const load = useCallback((status: string) => {
    setLoading(true);
    getJSON<{ orders: AdminOrderRow[] }>(
      `/api/admin/orders${status ? `?status=${encodeURIComponent(status)}` : ""}`
    )
      .then((res) => setOrders(res.orders))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(statusFilter);
  }, [load, statusFilter]);

  async function move(order: AdminOrderRow, target: OrderStatus) {
    setMoving(order.id);
    try {
      await patchJSON(`/api/admin/orders/${order.id}`, { status: target });
      toast.success(`${order.code}: ${TRANSITION_NOTES[target] ?? `moved to ${target}`}`);
      load(statusFilter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Transition failed");
    } finally {
      setMoving(null);
    }
  }

  if (loading && !orders) return <CenteredSpinner label="Loading orders..." />;

  if (error && !orders) {
    return (
      <EmptyState
        icon={ListOrdered}
        title="Orders unavailable"
        description={error}
        action={<Button onClick={() => load(statusFilter)}>Retry</Button>}
      />
    );
  }

  const rows = orders ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter orders by status">
        <button
          type="button"
          onClick={() => setStatusFilter("")}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            statusFilter === ""
              ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          All
        </button>
        {ORDER_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              statusFilter === s
                ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={ListOrdered}
          title="No orders match this filter"
          description="Place an order from the storefront or clear the status filter."
        />
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden md:block">
            <CardContent className="p-0">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 text-right font-medium">Items</th>
                    <th className="px-4 py-3 font-medium">Placed</th>
                    <th className="px-4 py-3 font-medium">Advance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {rows.map((o) => {
                    const moves = nextTransitions(o.status);
                    return (
                      <tr key={o.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900">
                        <td className="px-4 py-3 font-mono text-xs">{o.code}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">{o.customerName}</div>
                          <div className="text-xs text-zinc-500">{o.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{formatMoney(o.totalCents)}</td>
                        <td className="px-4 py-3 text-right">{o.itemCount}</td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{formatDateTime(o.createdAt)}</td>
                        <td className="px-4 py-3">
                          {moves.length === 0 ? (
                            <span className="text-xs text-zinc-400">terminal</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {moves.map((m) => (
                                <Button
                                  key={m}
                                  size="sm"
                                  variant={m === "CANCELLED" ? "outline" : "primary"}
                                  disabled={moving === o.id}
                                  onClick={() => move(o, m)}
                                >
                                  {m}
                                </Button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((o) => {
              const moves = nextTransitions(o.status);
              return (
                <Card key={o.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-zinc-500">{o.code}</span>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="mt-2 font-medium text-zinc-900 dark:text-zinc-100">{o.customerName}</div>
                  <div className="text-xs text-zinc-500">{o.email}</div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-zinc-400">Total</dt>
                      <dd className="font-semibold">{formatMoney(o.totalCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-zinc-400">Items</dt>
                      <dd>{o.itemCount}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-zinc-400">Placed</dt>
                      <dd className="text-xs">{formatDateTime(o.createdAt)}</dd>
                    </div>
                  </dl>
                  {moves.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {moves.map((m) => (
                        <Button
                          key={m}
                          size="sm"
                          variant={m === "CANCELLED" ? "outline" : "primary"}
                          disabled={moving === o.id}
                          onClick={() => move(o, m)}
                        >
                          {m}
                        </Button>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
          <p className="text-xs text-zinc-500">
            Stock-aware transitions: placed → paid → shipped → delivered; cancellation returns reserved stock.
          </p>
        </>
      )}
    </div>
  );
}
