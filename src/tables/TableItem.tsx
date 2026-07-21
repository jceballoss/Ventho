import { useDraggable } from "@dnd-kit/core";
import { useCallback } from "react";
import { Check, Users, Clock, Ban } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import {
  ARIA_LABELS,
  TABLE_STATUS_SOLID,
  TABLE_STATUS_SHAPE_CLASS,
} from "./hooks/useTableManager.constants";
import { TABLE_STATUS_LABELS, type TableStatus } from "./tableFormat";

// ---------------------------------------------------------------------------
// Shape dimensions (fixed pixels for consistent rendering)
// Positions (x, y) are still percentages of the canvas.
// ---------------------------------------------------------------------------

const SHAPE_SIZES: Record<string, { w: number; h: number }> = {
  round: { w: 84, h: 84 },
  square: { w: 76, h: 76 },
  rectangle: { w: 108, h: 64 },
};

// Non-colour cue per status: a distinct icon so state never relies on colour
// alone (WCAG + the product's explicit kitchen-legibility rule).
const STATUS_ICON: Record<TableStatus, LucideIcon> = {
  available: Check,
  occupied: Users,
  reserved: Clock,
  blocked: Ban,
};

// ---------------------------------------------------------------------------
// Seat indicator dots
// ---------------------------------------------------------------------------

function SeatDots({ seats, shape }: { seats: number; shape: string }) {
  const dots: React.ReactNode[] = [];
  const maxVisible = Math.min(seats, 8);

  for (let i = 0; i < maxVisible; i++) {
    const angle = (i / maxVisible) * 2 * Math.PI - Math.PI / 2;
    const r = shape === "rectangle" ? 42 : 46; // % radius
    const x = 50 + r * Math.cos(angle);
    const y = 50 + r * Math.sin(angle);

    dots.push(
      <div
        key={i}
        className="absolute rounded-full bg-white/90 border border-border"
        style={{
          width: "12%",
          height: "12%",
          left: `${x}%`,
          top: `${y}%`,
          transform: "translate(-50%, -50%)",
        }}
      />,
    );
  }

  if (seats > maxVisible) {
    dots.push(
      <div
        key="more"
        className="absolute flex items-center justify-center text-xs font-semibold text-muted-foreground"
        style={{
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
        }}
      >
        +{seats - maxVisible}
      </div>,
    );
  }

  return <>{dots}</>;
}

// ---------------------------------------------------------------------------
// Status indicator — colour + icon (dual cue)
// ---------------------------------------------------------------------------

function StatusIndicator({ status }: { status: TableStatus }) {
  const Icon = STATUS_ICON[status];
  return (
    <span
      className="absolute top-1 left-1 z-10 flex size-4 items-center justify-center rounded-full border border-white/60 text-white"
      style={{ backgroundColor: TABLE_STATUS_SOLID[status] }}
      aria-hidden="true"
    >
      <Icon className="size-2.5" strokeWidth={3} />
    </span>
  );
}

// ---------------------------------------------------------------------------
// Live-session indicator
// ---------------------------------------------------------------------------

function LiveSessionDot() {
  return (
    <span
      className="absolute -top-1 -right-1 z-10 flex size-3.5"
      aria-hidden="true"
    >
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />
      <span className="relative inline-flex size-3.5 rounded-full border-2 border-white bg-primary" />
    </span>
  );
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TableItemProps {
  table: Doc<"tables">;
  isEditMode: boolean;
  hasActiveSession: boolean;
  isSelected: boolean;
  onSelect: (table: Doc<"tables">) => void;
  onNudge: (id: Id<"tables">, dx: number, dy: number) => void;
}

// ---------------------------------------------------------------------------
// TableItem
// ---------------------------------------------------------------------------

export function TableItem({
  table,
  isEditMode,
  hasActiveSession,
  isSelected,
  onSelect,
  onNudge,
}: TableItemProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: table._id,
      data: { type: "table", table },
      disabled: !isEditMode,
    });

  const shape = table.shape as string;
  const size = SHAPE_SIZES[shape] ?? SHAPE_SIZES.round;
  const status = table.status as TableStatus;

  const style: React.CSSProperties = {
    position: "absolute",
    left: `${table.x}%`,
    top: `${table.y}%`,
    width: `${size.w}px`,
    height: `${size.h}px`,
    transform: `translate(-50%, -50%) ${
      transform
        ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
        : ""
    }${isSelected && !isDragging ? " scale(1.03)" : ""}`,
    opacity: isDragging ? 0.55 : 1,
    zIndex: isDragging ? 50 : isSelected ? 20 : 10,
  };

  const isRound = shape === "round";

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (isDragging) return;
      e.stopPropagation();
      onSelect(table);
    },
    [isDragging, onSelect, table],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isEditMode) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(table);
        }
        return;
      }

      switch (e.key) {
        case "ArrowUp":
          e.preventDefault();
          onNudge(table._id, 0, -1);
          break;
        case "ArrowDown":
          e.preventDefault();
          onNudge(table._id, 0, 1);
          break;
        case "ArrowLeft":
          e.preventDefault();
          onNudge(table._id, -1, 0);
          break;
        case "ArrowRight":
          e.preventDefault();
          onNudge(table._id, 1, 0);
          break;
      }
    },
    [isEditMode, onNudge, onSelect, table],
  );

  // Accessible name carries status in text, never colour alone.
  const accessibleName = `${ARIA_LABELS.tableItem(table.name)}, ${TABLE_STATUS_LABELS[status]}${hasActiveSession ? ", sesión activa" : ""}`;

  return (
    <div
      ref={setNodeRef}
      style={style}
      role="button"
      tabIndex={0}
      aria-label={accessibleName}
      aria-roledescription={isEditMode ? "draggable" : undefined}
      className={cn(
        "group flex flex-col items-center justify-center select-none",
        isEditMode ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        !isDragging &&
          "transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none",
      )}
      {...(isEditMode ? { ...listeners, ...attributes } : {})}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {/* Table shape */}
      <div
        className={cn(
          "relative w-full h-full flex flex-col items-center justify-center border-2",
          "transition-[box-shadow,filter,ring-color] duration-150 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none",
          isRound ? "rounded-full" : "rounded-lg",
          TABLE_STATUS_SHAPE_CLASS[status],
          isEditMode && "hover:brightness-[0.97] hover:shadow-lift",
          isDragging && "shadow-[var(--shadow-float)] brightness-[0.98]",
          isSelected &&
            "ring-2 ring-primary ring-offset-2 ring-offset-background shadow-lift",
        )}
      >
        {/* Seat dots */}
        <SeatDots seats={table.seats} shape={shape} />

        {/* Table name */}
        <span className="relative z-10 text-xs font-semibold leading-tight text-center px-1 line-clamp-2 text-foreground">
          {table.name}
        </span>

        {/* Status indicator — colour + icon */}
        <StatusIndicator status={status} />
      </div>

      {/* Live-session indicator */}
      {hasActiveSession && <LiveSessionDot />}
    </div>
  );
}
