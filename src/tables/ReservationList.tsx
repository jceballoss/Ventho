import { useState, useCallback, useMemo } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  CalendarDays,
  Plus,
  UserCheck,
  XCircle,
  UserX,
  CheckCircle2,
  Clock,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ReservationListProps {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
  onNewReservation: () => void;
  onEditReservation?: (reservation: Doc<"reservations">) => void;
}

// ---------------------------------------------------------------------------
// Status config
// ---------------------------------------------------------------------------

const STATUS_CONFIG: Record<
  string,
  { label: string; className: string; icon?: React.ComponentType<{ className?: string }> }
> = {
  confirmed: {
    label: "Confirmada",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
    icon: Clock,
  },
  seated: {
    label: "Sentados",
    className: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
    icon: UserCheck,
  },
  completed: {
    label: "Completada",
    className: "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelada",
    className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
    icon: XCircle,
  },
  no_show: {
    label: "No asistió",
    className: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
    icon: UserX,
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function todayString(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// ReservationList
// ---------------------------------------------------------------------------

export function ReservationList({
  vendorId,
  branchId,
  onNewReservation,
  onEditReservation,
}: ReservationListProps) {
  const [date, setDate] = useState(todayString());

  const reservations = useQuery(api.reservations.listByVendorAndDate, {
    vendorId,
    branchId,
    date,
  });
  const tables = useQuery(api.tables.listByVendor, { vendorId, branchId });

  const updateStatusMutation = useMutation(api.reservations.updateStatus);
  const cancelMutation = useMutation(api.reservations.cancel);

  // ── Table lookup ──
  const tableMap = useMemo(() => {
    const map = new Map<Id<"tables">, Doc<"tables">>();
    if (tables) {
      for (const t of tables) {
        map.set(t._id, t);
      }
    }
    return map;
  }, [tables]);

  // ── Status update handler ──
  const handleStatusChange = useCallback(
    async (
      reservation: Doc<"reservations">,
      status: "seated" | "completed" | "cancelled" | "no_show",
    ) => {
      try {
        if (status === "cancelled") {
          await cancelMutation({ reservationId: reservation._id });
        } else {
          await updateStatusMutation({
            reservationId: reservation._id,
            status,
          });
        }

        const labels: Record<string, string> = {
          seated: "sentada",
          completed: "completada",
          cancelled: "cancelada",
          no_show: "marcada como no presentado",
        };
        toast.success(`Reserva ${labels[status]}`);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al actualizar";
        toast.error(message);
      }
    },
    [updateStatusMutation, cancelMutation],
  );

  // ── Loading ──
  if (reservations === undefined || tables === undefined) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Header: date picker + new reservation button */}
      <div className="flex items-center justify-between mb-4 gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-muted-foreground" />
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-auto"
          />
        </div>

        <Button size="sm" onClick={onNewReservation}>
          <Plus className="size-4" />
          <span className="hidden sm:inline">Nueva reserva</span>
        </Button>
      </div>

      {/* Empty state */}
      {reservations.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <CalendarDays className="size-12 text-muted-foreground/40 mb-3" />
          <h3 className="text-lg font-semibold mb-1">
            No hay reservas para este día
          </h3>
          <p className="text-sm text-muted-foreground mb-4">
            Las reservas para {new Date(date + "T12:00:00").toLocaleDateString("es", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })} aparecerán aquí.
          </p>
          <Button variant="outline" size="sm" onClick={onNewReservation}>
            <Plus className="size-4" />
            Nueva reserva
          </Button>
        </div>
      ) : (
        /* Reservations list */
        <div className="space-y-2">
          {reservations.map((r) => {
            const table = r.tableId ? tableMap.get(r.tableId) : null;
            const config = STATUS_CONFIG[r.status] ?? STATUS_CONFIG.confirmed;

            return (
              <div
                key={r._id}
                className={cn(
                  "flex flex-col gap-2 rounded-lg border border-border bg-card p-4",
                  "hover:bg-muted/30 transition-colors duration-150",
                )}
              >
                {/* Top row: customer info */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-semibold text-sm truncate">
                      {r.customerName}
                    </h4>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                      <span className="flex items-center gap-1">
                        <Users className="size-3" />
                        {r.partySize}
                      </span>
                      <span>{r.time}</span>
                      {table && (
                        <span className="truncate max-w-[140px]">
                          {table.name}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Status badge */}
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium shrink-0",
                      config.className,
                    )}
                  >
                    {config.icon && <config.icon className="size-3" />}
                    {config.label}
                  </span>
                </div>

                {/* Notes — if present */}
                {r.notes && (
                  <p className="text-xs text-muted-foreground italic">
                    &ldquo;{r.notes}&rdquo;
                  </p>
                )}

                {/* Action buttons — based on status */}
                {r.status === "confirmed" && (
                  <div className="flex items-center gap-1.5 mt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStatusChange(r, "seated")}
                      className="h-7 text-xs"
                    >
                      <UserCheck className="size-3" />
                      Sentado
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStatusChange(r, "no_show")}
                      className="h-7 text-xs"
                    >
                      <UserX className="size-3" />
                      No asistió
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleStatusChange(r, "cancelled")}
                      className="h-7 text-xs text-destructive hover:text-destructive"
                    >
                      <XCircle className="size-3" />
                      Cancelar
                    </Button>

                    {/* Edit button — inline */}
                    {onEditReservation && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEditReservation(r)}
                        className="h-7 text-xs ml-auto"
                      >
                        Editar
                      </Button>
                    )}
                  </div>
                )}

                {r.status === "seated" && (
                  <div className="flex items-center gap-1.5 mt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStatusChange(r, "completed")}
                      className="h-7 text-xs"
                    >
                      <CheckCircle2 className="size-3" />
                      Completado
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
