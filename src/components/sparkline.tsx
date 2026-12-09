import { cn } from "@/lib/utils";

export interface SparkPoint {
  label: string;
  value: number;
  title: string;
}

/**
 * Lightweight CSS bar chart - no chart library, works offline, responsive.
 */
export function Sparkline({
  points,
  className,
  barClassName,
}: {
  points: SparkPoint[];
  className?: string;
  barClassName?: string;
}) {
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <div className={cn("flex h-28 items-end gap-[3px]", className)} role="img" aria-label="Daily orders over the last 30 days">
      {points.map((p) => (
        <div
          key={p.label}
          title={p.title}
          className={cn(
            "flex-1 rounded-t bg-emerald-500/70 transition-opacity hover:opacity-80 dark:bg-emerald-400/60",
            barClassName
          )}
          style={{ height: `${Math.max((p.value / max) * 100, 3)}%` }}
        />
      ))}
    </div>
  );
}
