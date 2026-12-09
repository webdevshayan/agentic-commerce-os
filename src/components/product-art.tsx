import { Cable, Headphones, Monitor, Package, Watch, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface ArtStyle {
  gradient: string;
  icon: LucideIcon;
  label: string;
}

const STYLES: Record<string, ArtStyle> = {
  audio: {
    gradient: "bg-gradient-to-br from-zinc-600 via-zinc-700 to-zinc-900",
    icon: Headphones,
    label: "Audio",
  },
  wearables: {
    gradient: "bg-gradient-to-br from-amber-300 via-orange-400 to-orange-600",
    icon: Watch,
    label: "Wearables",
  },
  workspace: {
    gradient: "bg-gradient-to-br from-teal-400 via-teal-500 to-emerald-600",
    icon: Monitor,
    label: "Workspace",
  },
  "power-cables": {
    gradient: "bg-gradient-to-br from-stone-400 via-stone-500 to-stone-700",
    icon: Cable,
    label: "Power",
  },
};

const FALLBACK: ArtStyle = {
  gradient: "bg-gradient-to-br from-zinc-500 via-zinc-600 to-zinc-800",
  icon: Package,
  label: "Store",
};

/**
 * Deterministic, dependency-free product artwork rendered from the category.
 * Keeps the storefront fully offline - no external images required.
 */
export function ProductArt({
  categorySlug,
  className,
  iconSize = 44,
}: {
  categorySlug: string;
  className?: string;
  iconSize?: number;
}) {
  const style = STYLES[categorySlug] ?? FALLBACK;
  const Icon = style.icon;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative flex items-center justify-center overflow-hidden rounded-xl",
        style.gradient,
        className
      )}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.25),transparent_55%)]" />
      <Icon style={{ width: iconSize, height: iconSize }} className="relative text-white/85" />
      <span className="absolute bottom-2 right-3 text-[10px] font-semibold uppercase tracking-widest text-white/70">
        {style.label}
      </span>
    </div>
  );
}
