import { useState, useCallback, useMemo } from "react";
import { Navigate } from "react-router";
import { useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import { MousePointerClick, PencilRuler } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { useTableManager } from "./hooks/useTableManager";
import {
  TableManagerHeader,
  TableViewTabs,
  type TableView,
} from "./TableManagerHeader";
import { TableStatusCounters } from "./TableStatusCounters";
import { TableCanvas } from "./TableCanvas";
import { TableSidePanel } from "./TableSidePanel";
import { TableLiveDetail } from "./TableLiveDetail";
import { TableInlineForm, type TableFormData } from "./TableInlineForm";
import { ReservationList } from "./ReservationList";
import { ReservationForm } from "./ReservationForm";
import { TABLE_STATUS_SOLID } from "./hooks/useTableManager.constants";
import {
  TABLE_STATUS_LABELS,
  SHAPE_LABELS,
  type TableStatus,
} from "./tableFormat";
import { ViewCrossfade } from "@/shared/ViewCrossfade";

type PanelMode = "empty" | "live" | "edit" | "create";

export function TableManagerPage() {
  const tm = useTableManager();
  const vendor = tm.vendor;

  const openSessionMutation = useMutation(api.tableSessions.openOrCreate);
  const updatePositionMutation = useMutation(api.tables.updatePosition);

  const [view, setView] = useState<TableView>("salon");
  const [isCreating, setIsCreating] = useState(false);

  // Reservations
  const [reservationFormOpen, setReservationFormOpen] = useState(false);
  const [editingReservation, setEditingReservation] =
    useState<Doc<"reservations"> | null>(null);

  const activeSessionTableIds = useMemo(() => {
    const set = new Set<Id<"tables">>();
    for (const s of tm.activeSessions) set.add(s.tableId);
    return set;
  }, [tm.activeSessions]);

  // ── Derived panel mode ──
  const panelMode: PanelMode = isCreating
    ? "create"
    : tm.selectedTable
      ? tm.isEditMode
        ? "edit"
        : "live"
      : "empty";

  const selectedHasSession = tm.selectedTable
    ? activeSessionTableIds.has(tm.selectedTable._id)
    : false;

  // ── Handlers ──
  const handleToggleEditMode = useCallback(
    (value: boolean) => {
      tm.setIsEditMode(value);
      setIsCreating(false);
      tm.setSelectedTable(null);
    },
    [tm],
  );

  const handleAddTable = useCallback(() => {
    tm.setSelectedTable(null);
    setIsCreating(true);
  }, [tm]);

  const handleSelectTable = useCallback(
    (table: Doc<"tables">) => {
      setIsCreating(false);
      tm.setSelectedTable(table);
    },
    [tm],
  );

  const handleClosePanel = useCallback(() => {
    setIsCreating(false);
    tm.setSelectedTable(null);
  }, [tm]);

  const handleSaveTable = useCallback(
    async (data: TableFormData) => {
      if (isCreating) {
        await tm.handleCreate({
          name: data.name,
          number: data.number,
          shape: data.shape,
          seats: data.seats,
        });
        setIsCreating(false);
      } else if (tm.selectedTable) {
        await tm.handleUpdate(tm.selectedTable._id, data);
        tm.setSelectedTable(null);
      }
    },
    [isCreating, tm],
  );

  const handleDeleteTable = useCallback(
    async (id: Id<"tables">) => {
      await tm.handleDelete(id);
    },
    [tm],
  );

  const handleOpenSession = useCallback(
    async (tableId: Id<"tables">) => {
      try {
        await openSessionMutation({ tableId });
        toast.success("Sesión abierta");
      } catch (err: unknown) {
        toast.error(
          err instanceof Error ? err.message : "Error al abrir la sesión",
        );
        throw err;
      }
    },
    [openSessionMutation],
  );

  const handleNudge = useCallback(
    async (id: Id<"tables">, dx: number, dy: number) => {
      const table = tm.tables.find((t) => t._id === id);
      if (!table) return;
      const newX = Math.max(0, Math.min(100, table.x + dx));
      const newY = Math.max(0, Math.min(100, table.y + dy));
      try {
        await updatePositionMutation({ id, x: newX, y: newY });
      } catch {
        // silent — nudge is a minor adjustment
      }
    },
    [tm.tables, updatePositionMutation],
  );

  // ── Reservation handlers ──
  const handleNewReservation = useCallback(() => {
    setEditingReservation(null);
    setReservationFormOpen(true);
  }, []);

  const handleEditReservation = useCallback(
    (reservation: Doc<"reservations">) => {
      setEditingReservation(reservation);
      setReservationFormOpen(true);
    },
    [],
  );

  const handleCloseReservationForm = useCallback(() => {
    setReservationFormOpen(false);
    setEditingReservation(null);
  }, []);

  // ── Loading ──
  if (tm.isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  // ── No vendor ──
  if (!vendor) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">
          No tenés un negocio registrado
        </h2>
        <p className="text-muted-foreground mb-4">
          Creá tu negocio en Ajustes para usar la gestión de mesas.
        </p>
        <Button onClick={() => (window.location.href = "/dashboard/settings")}>
          Ir a Ajustes
        </Button>
      </div>
    );
  }

  // ── Vendor gate: redirect non-restaurant ──
  if (vendor.vendorType !== "restaurante") {
    return <Navigate to="/dashboard" replace />;
  }

  // ── Panel header content ──
  const panelHeader = getPanelHeader(panelMode, tm.selectedTable);
  const panelContentKey =
    panelMode === "empty"
      ? "empty"
      : panelMode === "create"
        ? "create"
        : `${panelMode}-${tm.selectedTable?._id ?? "none"}`;

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] flex-col gap-4 md:h-[calc(100dvh-8rem)]">
      <TableManagerHeader
        view={view}
        isEditMode={tm.isEditMode}
        onToggleEditMode={handleToggleEditMode}
        onAddTable={handleAddTable}
      />

      {/* View tabs aligned with the table-state counters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TableViewTabs view={view} onViewChange={setView} />
        {view === "salon" && (
          <TableStatusCounters
            tables={tm.tables}
            activeSessionCount={tm.activeSessions.length}
          />
        )}
      </div>

      <ViewCrossfade viewKey={view} className="flex min-h-0 flex-1 flex-col">
        {view === "salon" ? (
          <div className="flex min-h-0 flex-1 gap-4">
            {/* Canvas */}
            <div className="flex min-w-0 flex-1 flex-col">
              <TableCanvas
                tables={tm.tables}
                activeSessionTableIds={activeSessionTableIds}
                selectedTableId={tm.selectedTable?._id ?? null}
                isEditMode={tm.isEditMode}
                canvasRef={tm.canvasRef}
                onDragEnd={tm.handleDragEnd}
                onSelectTable={handleSelectTable}
                onNudge={handleNudge}
              />
            </div>

            {/* Contextual panel */}
            <TableSidePanel
              open={panelMode !== "empty"}
              onClose={handleClosePanel}
              title={panelHeader.title}
              subtitle={panelHeader.subtitle}
              statusColor={panelHeader.statusColor}
              contentKey={panelContentKey}
            >
              {panelMode === "empty" && (
                <PanelEmptyState isEditMode={tm.isEditMode} />
              )}

              {panelMode === "create" && (
                <TableInlineForm
                  mode="create"
                  hasActiveSession={false}
                  onSave={handleSaveTable}
                  onCancel={handleClosePanel}
                />
              )}

              {panelMode === "edit" && tm.selectedTable && (
                <TableInlineForm
                  mode="edit"
                  table={tm.selectedTable}
                  hasActiveSession={selectedHasSession}
                  onSave={handleSaveTable}
                  onDelete={handleDeleteTable}
                  onCancel={handleClosePanel}
                />
              )}

              {panelMode === "live" && tm.selectedTable && (
                <TableLiveDetail
                  table={tm.selectedTable}
                  session={tm.selectedSession}
                  onCloseSession={tm.handleCloseSession}
                  onOpenSession={handleOpenSession}
                />
              )}
            </TableSidePanel>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ReservationList
              vendorId={vendor._id}
              branchId={tm.branch?._id}
              onNewReservation={handleNewReservation}
              onEditReservation={handleEditReservation}
            />
          </div>
        )}
      </ViewCrossfade>

      {/* Reservation form (modal) */}
      <ReservationForm
        open={reservationFormOpen}
        onClose={handleCloseReservationForm}
        vendorId={vendor._id}
        branchId={tm.branch?._id}
        reservation={editingReservation}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel header resolver
// ---------------------------------------------------------------------------

function getPanelHeader(
  mode: PanelMode,
  table: Doc<"tables"> | null,
): { title: string; subtitle?: string; statusColor?: string } {
  switch (mode) {
    case "create":
      return { title: "Nueva mesa", subtitle: "Agregá una mesa al salón" };
    case "edit":
      return table
        ? {
          title: table.name,
          subtitle: `Editar · ${SHAPE_LABELS[table.shape] ?? table.shape} · ${table.seats} asientos`,
          statusColor: TABLE_STATUS_SOLID[table.status as TableStatus],
        }
        : { title: "Editar mesa" };
    case "live":
      return table
        ? {
          title: table.name,
          subtitle: TABLE_STATUS_LABELS[table.status as TableStatus],
          statusColor: TABLE_STATUS_SOLID[table.status as TableStatus],
        }
        : { title: "Detalle" };
    default:
      return { title: "Panel" };
  }
}

// ---------------------------------------------------------------------------
// Empty state (desktop persistent panel)
// ---------------------------------------------------------------------------

function PanelEmptyState({ isEditMode }: { isEditMode: boolean }) {
  const Icon = isEditMode ? PencilRuler : MousePointerClick;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Icon className="size-6" />
      </div>
      <h3 className="text-sm font-semibold mb-1">
        {isEditMode ? "Editá tu salón" : "Seguí tus mesas"}
      </h3>
      <p className="max-w-[28ch] text-xs text-muted-foreground">
        {isEditMode
          ? "Tocá una mesa para editarla, arrastrala para moverla o creá una nueva."
          : "Tocá una mesa para ver su sesión activa y los pedidos en curso."}
      </p>
    </div>
  );
}
