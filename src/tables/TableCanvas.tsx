import { DndContext, DragOverlay, useDroppable } from "@dnd-kit/core";
import type { DragStartEvent, DragEndEvent } from "@dnd-kit/core";
import { useState, useCallback } from "react";
import { LayoutGrid } from "lucide-react";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { TableItem } from "./TableItem";
import {
  useDndSensors,
  snapToGrid,
  restrictToBoundingRect,
  ARIA_LABELS,
  TABLE_STATUS_SHAPE_CLASS,
} from "./hooks/useTableManager.constants";
import { cn } from "@/lib/utils";
import type { TableStatus } from "./tableFormat";

const TABLE_DROP_ANIMATION = {
  duration: 200,
  easing: "cubic-bezier(0.25, 1, 0.5, 1)",
} as const;

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TableCanvasProps {
  tables: Doc<"tables">[];
  activeSessionTableIds: Set<Id<"tables">>;
  selectedTableId: Id<"tables"> | null;
  isEditMode: boolean;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onDragEnd: (event: DragEndEvent) => void;
  onSelectTable: (table: Doc<"tables">) => void;
  onNudge: (id: Id<"tables">, dx: number, dy: number) => void;
}

// ---------------------------------------------------------------------------
// Drag overlay preview
// ---------------------------------------------------------------------------

function TableDragPreview({ table }: { table: Doc<"tables"> }) {
  const isRound = table.shape === "round";

  return (
    <div
      className={cn(
        "flex scale-110 flex-col items-center justify-center border-2 opacity-90 shadow-[var(--shadow-float)]",
        isRound ? "rounded-full" : "rounded-lg",
        TABLE_STATUS_SHAPE_CLASS[table.status as TableStatus],
      )}
      style={{ width: 84, height: 84 }}
    >
      <span className="max-w-[64px] truncate px-1 text-xs font-semibold text-foreground">
        {table.name}
      </span>
      <span className="text-xs text-muted-foreground">
        {table.seats} asientos
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Canvas drop zone (inner)
// ---------------------------------------------------------------------------

function CanvasDropZone({
  children,
  isOver,
  isEditMode,
}: {
  children: React.ReactNode;
  isOver: boolean;
  isEditMode: boolean;
}) {
  const { setNodeRef } = useDroppable({
    id: "canvas-zone",
    data: { zone: "canvas" },
  });

  return (
    <div
      ref={setNodeRef}
      role="region"
      aria-label={ARIA_LABELS.canvasRegion}
      className={cn(
        "relative w-full overflow-hidden rounded-lg border-2 transition-[border-color,background-color] duration-150 motion-reduce:transition-none",
        // Dashed "droppable" affordance only in edit mode; solid in live mode.
        isEditMode ? "border-dashed" : "border-solid",
        isOver ? "border-primary/50 bg-primary/5" : "border-border bg-muted/20",
      )}
      style={{ minHeight: "400px", height: "100%" }}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TableCanvas
// ---------------------------------------------------------------------------

export function TableCanvas({
  tables,
  activeSessionTableIds,
  selectedTableId,
  isEditMode,
  canvasRef,
  onDragEnd,
  onSelectTable,
  onNudge,
}: TableCanvasProps) {
  const sensors = useDndSensors();
  const modifiers = [snapToGrid(5), restrictToBoundingRect()];

  const [activeDragTable, setActiveDragTable] =
    useState<Doc<"tables"> | null>(null);
  const [isOver, setIsOver] = useState(false);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const table = tables.find((t) => t._id === event.active.id);
      setActiveDragTable(table ?? null);
    },
    [tables],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragTable(null);
      setIsOver(false);
      onDragEnd(event);
    },
    [onDragEnd],
  );

  const hasTables = tables.length > 0;

  return (
    <DndContext
      sensors={sensors}
      modifiers={modifiers}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={(event) => {
        setIsOver(event.over?.id === "canvas-zone");
      }}
      accessibility={{
        announcements: {
          onDragStart({ active }) {
            const t = tables.find((tb) => tb._id === active.id);
            return t
              ? `Agarraste mesa ${t.name}`
              : "Agarraste una mesa";
          },
          onDragOver({ active, over }) {
            const t = tables.find((tb) => tb._id === active.id);
            if (!over) return `${t?.name ?? "Mesa"} ya no está sobre una zona`;
            return `${t?.name ?? "Mesa"} se movió sobre zona de mesas`;
          },
          onDragEnd({ active, over }) {
            const t = tables.find((tb) => tb._id === active.id);
            if (!over) return `Soltaste ${t?.name ?? "una mesa"} fuera de zona`;
            return `Soltaste ${t?.name ?? "una mesa"}`;
          },
          onDragCancel({ active }) {
            const t = tables.find((tb) => tb._id === active.id);
            return `Cancelaste arrastrar ${t?.name ?? "una mesa"}`;
          },
        },
      }}
    >
      <div
        ref={canvasRef}
        className="flex flex-col flex-1 overflow-hidden"
      >
        {/* Canvas area */}
        <CanvasDropZone isOver={isOver} isEditMode={isEditMode}>
          {!hasTables ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <LayoutGrid className="size-6" />
              </div>
              <h3 className="text-base font-medium mb-1 text-foreground">
                No hay mesas todavía
              </h3>
              <p className="text-sm text-muted-foreground max-w-[280px]">
                Activá el modo edición y tocá &ldquo;Agregar mesa&rdquo; para
                crear tu primera mesa y arrastrala en el plano.
              </p>
            </div>
          ) : (
            tables.map((table) => (
              <TableItem
                key={table._id}
                table={table}
                isEditMode={isEditMode}
                hasActiveSession={activeSessionTableIds.has(table._id)}
                isSelected={selectedTableId === table._id}
                onSelect={onSelectTable}
                onNudge={onNudge}
              />
            ))
          )}
        </CanvasDropZone>
      </div>

      {/* Drag overlay */}
      <DragOverlay dropAnimation={TABLE_DROP_ANIMATION}>
        {activeDragTable ? (
          <TableDragPreview table={activeDragTable} />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
