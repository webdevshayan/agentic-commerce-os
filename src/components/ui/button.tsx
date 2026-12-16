import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "outline"
  | "ghost"
  | "destructive"
  | "subtle";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string
): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 disabled:pointer-events-none disabled:opacity-50",
    variant === "primary" &&
      "bg-zinc-900 text-zinc-50 hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200",
    variant === "outline" &&
      "border border-zinc-300 bg-transparent hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800",
    variant === "ghost" && "hover:bg-zinc-100 dark:hover:bg-zinc-800",
    variant === "destructive" && "bg-rose-600 text-white hover:bg-rose-700",
    variant === "subtle" &&
      "bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
    size === "sm" && "h-8 px-3 text-xs max-sm:h-11 max-sm:px-4",
    size === "md" && "h-10 px-4 text-sm max-sm:h-11",
    size === "lg" && "h-11 px-6 text-sm",
    size === "icon" && "h-9 w-9 p-0 max-sm:h-11 max-sm:w-11",
    className
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}
