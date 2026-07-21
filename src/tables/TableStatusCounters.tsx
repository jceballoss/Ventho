import { useMemo } from "react";
import type { Doc } from "../../convex/_generated/dataModel";
import { TABLE_STATUS_SOLID } from "./hooks/useTableManager.constants";
import { TABLE_STATUS_LABELS, type TableStatus } from "./tableFormat";

interface TableStatusCountersProps {
  tables: Doc<"tables">[];
  activeSessionCount: number;
}

const ORDER: TableStatus[] = ["available", "occupied", "reserved", "blocked"];

/**
 * Glanceable strip of table-state counts plus active sessions. Computed
 * client-side from already-loaded data, so it adds no query cost. It gives the
 * floor's status "in under a second" without leaving the plan.
 */
export function TableStatusCounters({
  tables,
  activeSessionCount,
}: TableStatusCountersProps) {
  const counts = useMemo(() => {
    const map: Record<TableStatus, number> = {
      available: 0,
      occupied: 0,
      reserved: 0,
      blocked: 0,
    };
    for (const t of tables) {
      const s = t.status as TableStatus;
      if (s in map) map[s] += 1;
    }
    return map;
  }, [tables]);

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Resumen del salón"
    >
      {ORDER.map((status) => (
        <div
          key={status}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5"
        >
          <span
            className="size-2.5 rounded-full shrink-0"
            style={{ backgroundColor: TABLE_STATUS_SOLID[status] }}
            aria-hidden
          />
          <span className="text-xs text-muted-foreground">
            {TABLE_STATUS_LABELS[status]}
          </span>
          <span className="text-sm font-semibold tabular-nums transition-[color,transform] duration-150 motion-reduce:transition-none">
            {counts[status]}
          </span>
        </div>
      ))}

      <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5">
        <span className="relative flex size-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        <span className="text-xs text-primary/80">Sesiones activas</span>
        <span className="text-sm font-semibold tabular-nums text-primary transition-[color,transform] duration-150 motion-reduce:transition-none">
          {activeSessionCount}
        </span>
      </div>
    </div>
  );
}
