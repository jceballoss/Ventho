import {
  KeyboardSensor as KeyboardSensorClass,
  PointerSensor as PointerSensorClass,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Modifier } from "@dnd-kit/core";

// ---------------------------------------------------------------------------
// ARIA labels
// ---------------------------------------------------------------------------

export const ARIA_LABELS = {
  tableItem: (name: string) => name,
  dragTable: (name: string) => `Arrastrar mesa ${name}`,
  canvasRegion: "Plano de mesas — arrastra para posicionarlas",
  nudgeUp: "Mover hacia arriba",
  nudgeDown: "Mover hacia abajo",
  nudgeLeft: "Mover hacia izquierda",
  nudgeRight: "Mover hacia derecha",
  editMode: "Modo edición — mesas arrastrables",
  liveMode: "Modo en vivo — solo visualización",
  addTable: "Agregar mesa",
  selectTable: (name: string) => `Seleccionar mesa ${name}`,
};

export const LIVE_REGION_MESSAGES = {
  tableMoved: (name: string) => `Mesa ${name} movida`,
  tableAdded: (name: string) => `Mesa ${name} agregada`,
  tableDeleted: (name: string) => `Mesa ${name} eliminada`,
  tableUpdated: (name: string) => `Mesa ${name} actualizada`,
  sessionClosed: (name: string) => `Sesión de mesa ${name} cerrada`,
};

// ---------------------------------------------------------------------------
// DnD sensors
// ---------------------------------------------------------------------------

export function useDndSensors() {
  return useSensors(
    useSensor(PointerSensorClass, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensorClass),
  );
}

// ---------------------------------------------------------------------------
// Snap-to-grid modifier — snaps delta to nearest 5% grid step
// ---------------------------------------------------------------------------

export function snapToGrid(gridSize: number): Modifier {
  return ({ transform, containerNodeRect }) => {
    if (!containerNodeRect) return transform;

    const gridStepX = (containerNodeRect.width * gridSize) / 100;
    const gridStepY = (containerNodeRect.height * gridSize) / 100;

    return {
      ...transform,
      x: Math.round(transform.x / gridStepX) * gridStepX,
      y: Math.round(transform.y / gridStepY) * gridStepY,
    };
  };
}

// ---------------------------------------------------------------------------
// Bounding-rect modifier — prevents dragging outside canvas
// ---------------------------------------------------------------------------

export function restrictToBoundingRect(): Modifier {
  return ({ transform, containerNodeRect, draggingNodeRect }) => {
    if (!containerNodeRect || !draggingNodeRect) return transform;

    // Compute original position within container
    const originalLeft =
      draggingNodeRect.left - transform.x - containerNodeRect.left;
    const originalTop =
      draggingNodeRect.top - transform.y - containerNodeRect.top;

    const maxX = containerNodeRect.width - draggingNodeRect.width - originalLeft;
    const maxY =
      containerNodeRect.height - draggingNodeRect.height - originalTop;

    return {
      ...transform,
      x: Math.max(-originalLeft, Math.min(transform.x, maxX)),
      y: Math.max(-originalTop, Math.min(transform.y, maxY)),
    };
  };
}

// ---------------------------------------------------------------------------
// CSS constants
// ---------------------------------------------------------------------------

export const IDLE_TRANSITION = "transition-transform duration-200 ease-out";
export const DRAG_OVERLAY_TRANSITION =
  "transition-transform duration-150 ease-out";

// ---------------------------------------------------------------------------
// Table-status colour system
// ---------------------------------------------------------------------------
// Table states map onto the sanctioned Ventho status vocabulary (DESIGN.md
// tokens), not raw Tailwind hex. This keeps the plan on-brand and removes the
// off-system purple. Solid values are CSS vars (safe for inline `background`);
// shape classes use the light-tint + saturated-border pattern from the badges.

import type { TableStatus } from "../tableFormat";

export const TABLE_STATUS_SOLID: Record<TableStatus, string> = {
  available: "var(--status-ready)", // green — free
  occupied: "var(--status-new)", // blue — active table
  reserved: "var(--status-paid)", // amber — held, not yet in use
  blocked: "var(--muted-foreground)", // iron — out of service
};

export const TABLE_STATUS_SHAPE_CLASS: Record<TableStatus, string> = {
  available: "bg-status-ready-light border-status-ready/45",
  occupied: "bg-status-new-light border-status-new/45",
  reserved: "bg-status-paid-light border-status-paid/45",
  blocked: "bg-muted border-border",
};
