import { useState, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../../convex/_generated/api";
import { toast } from "sonner";
import type { Id, Doc } from "../../../convex/_generated/dataModel";
import type { DragEndEvent } from "@dnd-kit/core";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";

export type TableDoc = Doc<"tables">;
export type TableSessionDoc = Doc<"tableSessions"> & {
  table: Doc<"tables"> | null;
};

type TableManagerResult = {
  isLoading: boolean;
  vendor: Doc<"vendors"> | undefined;
  branch: Doc<"branches"> | undefined;
  tables: TableDoc[];
  activeSessions: TableSessionDoc[];
  isEditMode: boolean;
  selectedTable: TableDoc | null;
  selectedSession: TableSessionDoc | undefined;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  setIsEditMode: (value: boolean) => void;
  setSelectedTable: (table: TableDoc | null) => void;
  handleDragEnd: (event: DragEndEvent) => void;
  handleCreate: (data: {
    name: string;
    number: number;
    shape: "round" | "square" | "rectangle";
    seats: number;
  }) => Promise<void>;
  handleUpdate: (
    id: Id<"tables">,
    data: Partial<{
      name: string;
      number: number;
      shape: "round" | "square" | "rectangle";
      seats: number;
      status: "available" | "occupied" | "reserved" | "blocked";
    }>,
  ) => Promise<void>;
  handleDelete: (id: Id<"tables">) => Promise<void>;
  handleCloseSession: (sessionId: Id<"tableSessions">) => Promise<void>;
};

// Candidate grid: 6 columns × 5 rows of sensible drop points across the plan.
const SLOT_COLS = [22, 33, 44, 55, 66, 77];
const SLOT_ROWS = [26, 40, 54, 68, 82];

/**
 * First grid cell not already occupied by a table (within a small radius), so
 * new tables never land on top of an existing one. Falls back to a jittered
 * point when every cell is taken.
 */
function findFreeSlot(tables: TableDoc[]): { x: number; y: number } {
  for (const y of SLOT_ROWS) {
    for (const x of SLOT_COLS) {
      const occupied = tables.some(
        (t) => Math.abs(t.x - x) < 7 && Math.abs(t.y - y) < 9,
      );
      if (!occupied) return { x, y };
    }
  }
  const jitter = (tables.length % 7) * 3;
  return { x: Math.min(88, 30 + jitter), y: Math.min(86, 30 + jitter) };
}

export function useTableManager(): TableManagerResult {
  const { vendor, branch } = useActiveBranch();

  const rawTables = useQuery(
    api.tables.listByVendor,
    vendor ? { vendorId: vendor._id, branchId: branch?._id } : "skip",
  );
  const rawSessions = useQuery(
    api.tableSessions.listActiveByVendor,
    vendor ? { vendorId: vendor._id, branchId: branch?._id } : "skip",
  );

  const createMutation = useMutation(api.tables.create);
  const updateMutation = useMutation(api.tables.update);
  const updatePositionMutation = useMutation(api.tables.updatePosition);
  const removeMutation = useMutation(api.tables.remove);
  const closeSessionMutation = useMutation(api.tableSessions.close);

  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedTable, setSelectedTable] = useState<TableDoc | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);

  const isLoading =
    rawTables === undefined || rawSessions === undefined || vendor === undefined;

  const tables = rawTables ?? [];
  const activeSessions = rawSessions ?? [];

  const selectedSession = selectedTable
    ? activeSessions.find((s) => s.tableId === selectedTable._id)
    : undefined;

  // ── Drag end handler ──
  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, delta } = event;
      if (!canvasRef.current) return;

      const tableId = active.id as Id<"tables">;
      const table = tables.find((t) => t._id === tableId);
      if (!table) return;

      const canvasRect = canvasRef.current.getBoundingClientRect();

      // Convert percentage position to pixels, add delta, convert back
      const initialPixelX = (table.x / 100) * canvasRect.width;
      const initialPixelY = (table.y / 100) * canvasRect.height;

      const newX = Math.max(
        0,
        Math.min(
          100,
          Math.round(((initialPixelX + delta.x) / canvasRect.width) * 100),
        ),
      );
      const newY = Math.max(
        0,
        Math.min(
          100,
          Math.round(((initialPixelY + delta.y) / canvasRect.height) * 100),
        ),
      );

      if (Math.abs(newX - table.x) < 1 && Math.abs(newY - table.y) < 1) return;

      try {
        await updatePositionMutation({ id: tableId, x: newX, y: newY });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al mover mesa";
        toast.error(message);
      }
    },
    [tables, updatePositionMutation],
  );

  // ── Create table ──
  const handleCreate = useCallback(
    async (data: {
      name: string;
      number: number;
      shape: "round" | "square" | "rectangle";
      seats: number;
    }) => {
      if (!vendor) return;
      // Place the new table in the first free grid cell instead of stacking at
      // center. Free-slot detection (not tables.length) avoids overlaps after
      // deletions and never repeats an occupied position.
      const { x, y } = findFreeSlot(tables);
      try {
        await createMutation({
          vendorId: vendor._id,
          branchId: branch?._id,
          name: data.name,
          number: data.number,
          shape: data.shape,
          seats: data.seats,
          x,
          y,
          width: 8,
          height: 8,
        });
        toast.success(`Mesa "${data.name}" creada`);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al crear mesa";
        toast.error(message);
      }
    },
    [vendor, branch, createMutation, tables],
  );

  // ── Update table ──
  const handleUpdate = useCallback(
    async (
      id: Id<"tables">,
      data: Partial<{
        name: string;
        number: number;
        shape: "round" | "square" | "rectangle";
        seats: number;
        status: "available" | "occupied" | "reserved" | "blocked";
      }>,
    ) => {
      try {
        await updateMutation({ id, ...data });
        toast.success("Mesa actualizada");
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al actualizar mesa";
        toast.error(message);
      }
    },
    [updateMutation],
  );

  // ── Delete table ──
  const handleDelete = useCallback(
    async (id: Id<"tables">) => {
      try {
        await removeMutation({ id });
        setSelectedTable(null);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al eliminar mesa";
        toast.error(message);
        throw err; // re-throw so the form can handle it
      }
    },
    [removeMutation],
  );

  // ── Close session ──
  const handleCloseSession = useCallback(
    async (sessionId: Id<"tableSessions">) => {
      try {
        await closeSessionMutation({ sessionId });
        toast.success("Mesa cerrada");
        setSelectedTable(null);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al cerrar mesa";
        toast.error(message);
      }
    },
    [closeSessionMutation],
  );

  return {
    isLoading,
    vendor,
    branch,
    tables,
    activeSessions,
    isEditMode,
    selectedTable,
    selectedSession,
    canvasRef,
    setIsEditMode,
    setSelectedTable,
    handleDragEnd,
    handleCreate,
    handleUpdate,
    handleDelete,
    handleCloseSession,
  };
}
