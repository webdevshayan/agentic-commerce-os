"use client";

import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { getJSON } from "@/lib/client";
import { formatMoney, formatDate } from "@/lib/format";
import type { CustomerRowDTO } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CenteredSpinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRowDTO[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    getJSON<{ customers: CustomerRowDTO[] }>("/api/admin/customers")
      .then((res) => setCustomers(res.customers))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !customers) return <CenteredSpinner label="Loading customers..." />;

  if (error && !customers) {
    return (
      <EmptyState
        icon={Users}
        title="Customers unavailable"
        description={error}
        action={<Button onClick={load}>Retry</Button>}
      />
    );
  }

  const rows = customers ?? [];
  const totalLtv = rows.reduce((sum, c) => sum + c.ltvCents, 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        {rows.length} customers · lifetime value of non-cancelled orders:{" "}
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{formatMoney(totalLtv)}</span> ·
        sorted by LTV.
      </p>

      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers yet"
          description="Customers appear here after the first checkout on the storefront."
        />
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden md:block">
            <CardContent className="p-0">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 text-right font-medium">Orders</th>
                    <th className="px-4 py-3 text-right font-medium">Cancelled</th>
                    <th className="px-4 py-3 text-right font-medium">Lifetime value</th>
                    <th className="px-4 py-3 font-medium">Last order</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {rows.map((c) => (
                    <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900">
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">{c.name}</div>
                        <div className="text-xs text-zinc-500">{c.email}</div>
                      </td>
                      <td className="px-4 py-3 text-right">{c.orderCount}</td>
                      <td className="px-4 py-3 text-right">{c.cancelledCount}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatMoney(c.ltvCents)}</td>
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {c.lastOrderAt ? formatDate(c.lastOrderAt) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="font-medium text-zinc-900 dark:text-zinc-100">{c.name}</div>
                <div className="text-xs text-zinc-500">{c.email}</div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-zinc-400">Orders</dt>
                    <dd>
                      {c.orderCount} ({c.cancelledCount} cancelled)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-zinc-400">LTV</dt>
                    <dd className="font-semibold">{formatMoney(c.ltvCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-zinc-400">Last order</dt>
                    <dd className="text-xs">{c.lastOrderAt ? formatDate(c.lastOrderAt) : "—"}</dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
