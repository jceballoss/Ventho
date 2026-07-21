import { Plus, PencilRuler } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/switch";
import { cn } from "@/lib/utils";

export type TableView = "salon" | "reservas";

const VIEWS: { value: TableView; label: string }[] = [
  { value: "salon", label: "Salón" },
  { value: "reservas", label: "Reservas" },
];

// ---------------------------------------------------------------------------
// View segmented control (rendered in its own row, aligned with the counters)
// ---------------------------------------------------------------------------

export function TableViewTabs({
  view,
  onViewChange,
}: {
  view: TableView;
  onViewChange: (view: TableView) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Vista"
      className="inline-flex items-center rounded-[10px] border border-border bg-secondary p-0.5"
    >
      {VIEWS.map((v) => {
        const active = view === v.value;
        return (
          <button
            key={v.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onViewChange(v.value)}
            className={cn(
              "min-h-9 rounded-[8px] px-3.5 text-sm font-medium transition-[color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              active
                ? "bg-card text-foreground shadow-rest"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {v.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header: title + edit switch + add
// ---------------------------------------------------------------------------

interface TableManagerHeaderProps {
  view: TableView;
  isEditMode: boolean;
  onToggleEditMode: (value: boolean) => void;
  onAddTable: () => void;
}

export function TableManagerHeader({
  view,
  isEditMode,
  onToggleEditMode,
  onAddTable,
}: TableManagerHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Left: title */}
      <div>
        <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.01em]">
          Mesas
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5 hidden sm:block">
          Diseñá el salón y seguí las sesiones en vivo
        </p>
      </div>

      {/* Right: edit switch + add (salón only) */}
      {view === "salon" && (
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2.5 rounded-[10px] border border-border bg-card px-3 py-2 cursor-pointer select-none">
            <PencilRuler
              className={cn(
                "size-4 transition-colors duration-150 motion-reduce:transition-none",
                isEditMode ? "text-primary" : "text-muted-foreground",
              )}
            />
            <span className="text-sm font-medium">Modo edición</span>
            <Switch
              checked={isEditMode}
              onCheckedChange={onToggleEditMode}
              aria-label="Activar modo edición del salón"
            />
          </label>

          {isEditMode && (
            <Button
              size="touch"
              onClick={onAddTable}
              className="shrink-0 animate-in fade-in slide-in-from-right-2 duration-200 motion-reduce:animate-none"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">Agregar mesa</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
