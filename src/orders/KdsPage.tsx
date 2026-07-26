import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useState, useEffect, useCallback } from "react";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Button } from "@/shared/ui/button";
import { toast } from "sonner";
import { ChefHat, Clock, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Id } from "../../convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";

type BoardColumn = FunctionReturnType<typeof api.orders.getBoard>["columns"][number];

function elapsedMinutes(ts: number, now: number) {
  return Math.floor((now - ts) / 60000);
}

function formatElapsed(ts: number, now: number) {
  const m = elapsedMinutes(ts, now);
  if (m < 1) return "Ahora";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/**
 * Kitchen Display System: tablero para cocina. Muestra solo las etapas cuyo
 * responsable es "cocina" (o de preparación/listo), y permite avanzar cada
 * comanda a la siguiente etapa de cocina.
 */
export function KdsPage() {
  const { vendor, branch, isLoading } = useActiveBranch();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const board = useQuery(
    api.orders.getBoard,
    vendor ? { vendorId: vendor._id, branchId: branch?._id } : "skip",
  );
  const transition = useMutation(api.orders.transition);

  const advance = useCallback(
    async (orderId: Id<"orders">, toStageId: Id<"orderStages">) => {
      try {
        await transition({ orderId, toStageId });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "No se pudo avanzar");
      }
    },
    [transition],
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        No hay un negocio activo.
      </div>
    );
  }

  // Columnas relevantes para cocina: rol cocina o buckets de preparación/listo.
  const kitchenColumns = (board?.columns ?? []).filter(
    (c) =>
      c.stage.role === "cocina" ||
      c.stage.systemBucket === "in_preparation" ||
      c.stage.systemBucket === "ready",
  );

  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <ChefHat className="size-6 text-primary" />
        <div>
          <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.01em]">
            Cocina (KDS)
          </h1>
          <p className="text-sm text-muted-foreground">
            Comandas en preparación · toca para avanzar
          </p>
        </div>
      </div>

      {board === undefined ? (
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      ) : kitchenColumns.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No hay etapas de cocina configuradas. Definí etapas con responsable
          &quot;Cocina&quot; en Ajustes.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kitchenColumns.map((col) => (
            <KdsColumn
              key={col.stage._id}
              column={col}
              now={now}
              onAdvance={advance}
            />
          ))}
        </div>
      )}
    </>
  );
}

function KdsColumn({
  column,
  now,
  onAdvance,
}: {
  column: BoardColumn;
  now: number;
  onAdvance: (orderId: Id<"orders">, toStageId: Id<"orderStages">) => void;
}) {
  // Siguiente etapa de cocina (o la inmediata siguiente).
  const nextKitchen =
    column.nextStages.find((s) => s.role === "cocina") ??
    column.nextStages[0];
  const target = column.stage.targetMinutes;

  return (
    <div className="rounded-xl border border-border bg-secondary">
      <div className="flex items-center justify-between border-b border-border bg-card/60 px-3 py-2.5">
        <span className="font-semibold text-sm">{column.stage.name}</span>
        <span className="inline-flex items-center justify-center min-w-7 h-6 px-2 rounded-full border border-border bg-card text-xs font-semibold tabular-nums">
          {column.orders.length}
        </span>
      </div>
      <div className="flex flex-col gap-2.5 p-2.5 min-h-[120px]">
        {column.orders.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Sin comandas
          </p>
        ) : (
          column.orders.map((order) => {
            const overdue = target !== undefined && elapsedMinutes(order._creationTime, now) > target;
            return (
              <div
                key={order._id}
                className="rounded-[10px] border border-border bg-card p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold tabular-nums leading-none">
                    #{order.orderNumber}
                  </span>
                  <span
                    className={cn(
                      "flex items-center gap-1 text-xs font-semibold tabular-nums",
                      overdue ? "text-[var(--status-cancelled)]" : "text-muted-foreground",
                    )}
                  >
                    <Clock className="size-3.5" />
                    {formatElapsed(order._creationTime, now)}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium">{order.pickupName}</p>
                <ul className="mt-2 space-y-1">
                  {order.items.map((item, i) => (
                    <li key={i} className="text-sm leading-snug">
                      <span className="font-semibold tabular-nums">
                        {item.quantity}×
                      </span>{" "}
                      {item.productName}
                      {item.options && item.options.length > 0 && (
                        <span className="block pl-4 text-xs italic text-muted-foreground">
                          {item.options.map((o) => o.optionName).join(", ")}
                        </span>
                      )}
                      {item.notes && (
                        <span className="block pl-4 text-xs text-muted-foreground">
                          Nota: {item.notes}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {nextKitchen && (
                  <Button
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => onAdvance(order._id, nextKitchen._id)}
                  >
                    {nextKitchen.name}
                    <ArrowRight className="size-4" />
                  </Button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
