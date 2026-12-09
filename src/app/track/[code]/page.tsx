"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Circle,
  Clock,
  Package,
  PackageSearch,
  Truck,
  Wallet,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { getJSON } from "@/lib/client";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { OrderDetailDTO, OrderStatus } from "@/lib/types";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CenteredSpinner } from "@/components/ui/spinner";

const STEP_ICONS: Record<string, LucideIcon> = {
  PLACED: Clock,
  PAID: Wallet,
  SHIPPED: Truck,
  DELIVERED: CheckCircle2,
};

const STEP_LABELS: Record<string, string> = {
  PLACED: "Order placed",
  PAID: "Payment received",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
};

export default function TrackOrderPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code ?? "";
  const [order, setOrder] = useState<OrderDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    setError(null);
    getJSON<{ order: OrderDetailDTO }>(`/api/orders/${encodeURIComponent(code)}`)
      .then((d) => setOrder(d.order))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) return <CenteredSpinner label="Loading order..." />;

  if (error || !order) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={PackageSearch}
          title={`No order found for "${code}"`}
          description={error ?? "Double-check the code and try again."}
          action={
            <Link href="/track" className={buttonClasses("primary", "md")}>
              Try another code
            </Link>
          }
        />
      </div>
    );
  }

  const eventByStatus = new Map(order.events.map((e) => [e.status, e]));
  const cancelled = order.status === "CANCELLED";
  const steps: OrderStatus[] = ["PLACED", "PAID", "SHIPPED", "DELIVERED"];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Order code
            </p>
            <p className="mt-1 font-mono text-xl font-bold tracking-wider text-zinc-900 dark:text-zinc-50">
              {order.code}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Placed {formatDateTime(order.createdAt)}
            </p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        <ol className="mt-6 space-y-1">
          {steps.map((step) => {
            const event = eventByStatus.get(step);
            const Icon = STEP_ICONS[step] ?? Circle;
            const done = Boolean(event);
            return (
              <li key={step} className="relative flex gap-3 pb-4 last:pb-0">
                {step !== "DELIVERED" ? (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[15px] top-8 h-full w-px ${done && !cancelled ? "bg-emerald-400" : "bg-zinc-200 dark:bg-zinc-800"}`}
                  />
                ) : null}
                <span
                  className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    done
                      ? cancelled
                        ? "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
                        : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "border border-zinc-300 text-zinc-300 dark:border-zinc-700 dark:text-zinc-600"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="pt-1">
                  <p
                    className={`text-sm font-medium ${
                      done ? "text-zinc-900 dark:text-zinc-100" : "text-zinc-400 dark:text-zinc-600"
                    }`}
                  >
                    {STEP_LABELS[step]}
                  </p>
                  {event ? (
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDateTime(event.createdAt)}
                      {event.note ? ` - ${event.note}` : ""}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
          {cancelled ? (
            <li className="flex gap-3 border-t border-dashed border-rose-200 pt-4 dark:border-rose-500/30">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                <XCircle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="pt-1">
                <p className="text-sm font-medium text-rose-700 dark:text-rose-300">Order cancelled</p>
                {eventByStatus.get("CANCELLED") ? (
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {formatDateTime(eventByStatus.get("CANCELLED")!.createdAt)}
                    {eventByStatus.get("CANCELLED")!.note
                      ? ` - ${eventByStatus.get("CANCELLED")!.note}`
                      : ""}
                  </p>
                ) : null}
              </div>
            </li>
          ) : null}
        </ol>
      </Card>

      <Card className="mt-6 p-6">
        <h2 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          Items
        </h2>
        <ul className="mt-4 space-y-3">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                <Package className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/product/${i.slug}`}
                  className="line-clamp-1 text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                >
                  {i.name}
                </Link>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {i.qty} x {formatMoney(i.unitPriceCents)}
                </p>
              </div>
              <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {formatMoney(i.qty * i.unitPriceCents)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-between border-t border-zinc-200 pt-4 text-sm font-semibold dark:border-zinc-800">
          <span className="text-zinc-500 dark:text-zinc-400">Total</span>
          <span className="text-zinc-900 dark:text-zinc-100">{formatMoney(order.totalCents)}</span>
        </div>
        <div className="mt-5 grid gap-4 text-xs sm:grid-cols-2">
          <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/50">
            <p className="font-semibold uppercase tracking-widest text-zinc-400">Ship to</p>
            <p className="mt-1 text-zinc-700 dark:text-zinc-300">{order.shippingName}</p>
            <p className="text-zinc-500 dark:text-zinc-400">{order.shippingAddress}</p>
          </div>
          {order.billingAddress ? (
            <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/50">
              <p className="font-semibold uppercase tracking-widest text-zinc-400">Billing</p>
              <p className="mt-1 text-zinc-700 dark:text-zinc-300">{order.email}</p>
              <p className="text-zinc-500 dark:text-zinc-400">{order.billingAddress}</p>
            </div>
          ) : null}
        </div>
      </Card>

      <p className="mt-6 text-center text-xs text-zinc-400">
        Ordered with your email?{" "}
        <Link href="/orders" className="font-medium text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100">
          Look up all your orders
        </Link>
      </p>
    </div>
  );
}
