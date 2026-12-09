import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "default"
  | "outline"
  | "subtle"
  | "emerald"
  | "amber"
  | "rose"
  | "teal";

export function Badge({
  variant = "default",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        variant === "default" && "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900",
        variant === "outline" &&
          "border border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300",
        variant === "subtle" && "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
        variant === "emerald" && "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
        variant === "amber" && "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
        variant === "rose" && "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
        variant === "teal" && "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300",
        className
      )}
      {...props}
    />
  );
}
