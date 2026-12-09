import { Badge } from "./badge";
import { statusBadgeClass, statusLabel } from "@/lib/format";

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${statusBadgeClass(status)}`}
    >
      {statusLabel(status)}
    </span>
  );
}

export { Badge };
