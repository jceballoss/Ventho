import { useState, useCallback, useMemo, useEffect } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import { Clock, Users, Receipt, QrCode } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { StatusBadge, type OrderStatus } from "@/shared/ui/status-badge";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import type { TableSessionDoc } from "./hooks/useTableManager";
import {
  formatPrice,
  formatDuration,
  TABLE_STATUS_LABELS,
  SHAPE_LABELS,
  type TableStatus,
} from "./tableFormat";

interface TableLiveDetailProps {
  table: Doc<"tables">;
  session: TableSessionDoc | undefined;
  onCloseSession: (sessionId: Id<"tableSessions">) => Promise<void>;
  onOpenSession: (tableId: Id<"tables">) => Promise<void>;
}

type OrderItem = { productName: string; quantity: number };

/**
 * Live-mode content for the side panel: session timer, the orders placed during
 * the session, running total, and the close-session action. Read-only for
 * layout; this is where staff track a table during service.
 */
export function TableLiveDetail({
  table,
  session,
  onCloseSession,
  onOpenSession,
}: TableLiveDetailProps) {
  const [closing, setClosing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);

  // Ticking clock scoped to this panel only (not the whole page), so the live
  // duration stays fresh without re-rendering the canvas. 15s keeps the
  // minute-granular label within a small lag at cheap cost.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (session?.status !== "active") return;
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, [session?.status]);

  const orders = useQuery(
    api.orders.listByTableSession,
    session?.status === "active" ? { tableSessionId: session._id } : "skip",
  );

  const assignableStaff = useQuery(api.staff.listAssignable, {
    vendorId: table.vendorId,
  });
  const assignStaff = useMutation(api.tables.assignStaff);

  const handleAssign = useCallback(
    async (value: string) => {
      try {
        await assignStaff({
          id: table._id,
          staffId: value === "" ? undefined : (value as Id<"staff">),
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "No se pudo asignar");
      }
    },
    [assignStaff, table._id],
  );

  const handleClose = useCallback(async () => {
    if (!session) return;
    setClosing(true);
    try {
      await onCloseSession(session._id);
      setConfirmingClose(false);
    } catch {
      // parent toasts
    } finally {
      setClosing(false);
    }
  }, [session, onCloseSession]);

  const handleOpen = useCallback(async () => {
    setOpening(true);
    try {
      await onOpenSession(table._id);
    } catch {
      // parent toasts
    } finally {
      setOpening(false);
    }
  }, [table._id, onOpenSession]);

  // Running total across non-cancelled orders.
  const runningTotal = useMemo(() => {
    if (!orders) return 0;
    return orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + o.totalAmount, 0);
  }, [orders]);

  const durationMs = session?.startedAt ? now - session.startedAt : 0;
  const canOpenSession =
    table.status === "available" || table.status === "occupied";

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Table meta */}
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" />
            {table.seats} asientos
          </span>
          <span aria-hidden>·</span>
          <span>{SHAPE_LABELS[table.shape] ?? table.shape}</span>
          <span aria-hidden>·</span>
          <span>{TABLE_STATUS_LABELS[table.status as TableStatus]}</span>
        </div>

        {/* Garzón asignado */}
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-muted/30 p-3">
          <label
            htmlFor="table-waiter"
            className="text-xs font-medium tracking-[0.02em] text-muted-foreground uppercase"
          >
            Garzón asignado
          </label>
          <select
            id="table-waiter"
            value={table.assignedStaffId ?? ""}
            onChange={(e) => void handleAssign(e.target.value)}
            className="h-9 min-w-[140px] rounded-lg border border-border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Sin asignar</option>
            {(assignableStaff ?? []).map((s) => (
              <option key={s.staffId} value={s.staffId}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {session ? (
          <>
            {/* Session timer */}
            <section
              aria-label="Duración de la sesión"
              className="flex items-center gap-3 rounded-[10px] border border-border bg-muted/30 p-4"
            >
              <div className="flex size-10 items-center justify-center rounded-full bg-status-ready-light text-status-ready">
                <Clock className="size-5" />
              </div>
              <div>
                <p className="text-xs font-medium tracking-[0.02em] text-muted-foreground uppercase">
                  Sesión activa
                </p>
                <p className="text-2xl font-semibold tabular-nums leading-tight">
                  {formatDuration(durationMs)}
                </p>
              </div>
            </section>

            {/* Orders */}
            <section aria-label="Pedidos de la mesa" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium tracking-[0.02em] text-muted-foreground uppercase">
                  Pedidos
                </h3>
                {orders !== undefined && (
                  <span className="inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full border border-border bg-card text-xs font-semibold tabular-nums">
                    {orders.length}
                  </span>
                )}
              </div>

              {orders === undefined ? (
                <div className="space-y-2">
                  <OrderRowSkeleton />
                  <OrderRowSkeleton />
                </div>
              ) : orders.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border py-8 text-center">
                  <Receipt className="size-6 text-muted-foreground/50 mb-2" />
                  <p className="text-sm text-muted-foreground max-w-[26ch]">
                    Todavía no hay pedidos en esta sesión.
                  </p>
                </div>
              ) : (
                <ul
                  key={`orders-${orders.length}`}
                  className="animate-panel-content-in space-y-2 motion-reduce:animate-none"
                >
                  {orders.map((order) => (
                    <li
                      key={order._id}
                      className="rounded-[10px] border border-border bg-background p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold tabular-nums">
                          #{order.orderNumber}
                        </span>
                        <StatusBadge status={order.status as OrderStatus} />
                      </div>
                      <p className="text-xs leading-snug text-muted-foreground">
                        {(order.items as OrderItem[])
                          .map((it) => `${it.quantity}× ${it.productName}`)
                          .join(" · ")}
                      </p>
                      <div className="flex items-center justify-between pt-1 border-t border-border/60">
                        <span className="text-xs text-muted-foreground">
                          {order.pickupName}
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatPrice(order.totalAmount)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Running total */}
            {orders && orders.length > 0 && (
              <section className="flex items-center justify-between rounded-[10px] bg-secondary px-4 py-3">
                <span className="text-sm font-medium">Total de la mesa</span>
                <span className="text-lg font-bold tabular-nums">
                  {formatPrice(runningTotal)}
                </span>
              </section>
            )}
          </>
        ) : (
          /* No active session */
          <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border py-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground mb-3">
              <QrCode className="size-6" />
            </div>
            <h3 className="text-sm font-semibold mb-1">Sin sesión activa</h3>
            <p className="text-xs text-muted-foreground max-w-[30ch]">
              La sesión se abre sola cuando un cliente escanea el QR. También
              podés abrirla manualmente para tomar pedidos.
            </p>
          </div>
        )}
      </div>

      {/* Sticky action */}
      <div className="border-t border-border px-5 py-4">
        <div
          key={
            session
              ? confirmingClose
                ? "confirm-close"
                : "close-action"
              : "open-action"
          }
          className="animate-panel-content-in motion-reduce:animate-none"
        >
          {session ? (
            confirmingClose ? (
              <div>
                <p className="mb-2 text-center text-sm font-medium">
                  ¿Liberar la mesa? La sesión finaliza y vuelve a estar disponible.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="touch"
                    className="flex-1"
                    onClick={() => setConfirmingClose(false)}
                    disabled={closing}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="destructive"
                    size="touch"
                    className="flex-1"
                    onClick={handleClose}
                    disabled={closing}
                  >
                    {closing ? "Liberando…" : "Sí, liberar"}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="destructive"
                size="touch"
                className="w-full"
                onClick={() => setConfirmingClose(true)}
              >
                Liberar mesa
              </Button>
            )
          ) : (
            <Button
              size="touch"
              className="w-full"
              onClick={handleOpen}
              disabled={opening || !canOpenSession}
            >
              {opening ? "Abriendo…" : "Abrir sesión"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function OrderRowSkeleton() {
  return (
    <div className="animate-pulse motion-reduce:animate-none rounded-[10px] border border-border bg-background p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="h-4 w-12 rounded bg-muted" />
        <div className="h-4 w-20 rounded bg-muted" />
      </div>
      <div className="h-3 w-full rounded bg-muted" />
      <div className="h-3 w-1/2 rounded bg-muted" />
    </div>
  );
}
