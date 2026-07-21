import { useState, useCallback, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { toast } from "sonner";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import type { TableStatus } from "./tableFormat";

type TableShape = "round" | "square" | "rectangle";

export interface TableFormData {
  name: string;
  number: number;
  shape: TableShape;
  seats: number;
  status?: TableStatus;
}

type FieldErrors = {
  name?: string;
  number?: string;
  seats?: string;
};

interface TableInlineFormProps {
  mode: "create" | "edit";
  table?: Doc<"tables"> | null;
  hasActiveSession: boolean;
  onSave: (data: TableFormData) => Promise<void>;
  onDelete?: (id: Id<"tables">) => Promise<void>;
  onCancel: () => void;
}

const SHAPE_OPTIONS: { value: TableShape; label: string }[] = [
  { value: "round", label: "Redonda" },
  { value: "square", label: "Cuadrada" },
  { value: "rectangle", label: "Rectangular" },
];

const STATUS_OPTIONS: { value: TableStatus; label: string }[] = [
  { value: "available", label: "Disponible" },
  { value: "occupied", label: "Ocupada" },
  { value: "reserved", label: "Reservada" },
  { value: "blocked", label: "Bloqueada" },
];

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-xs font-medium text-status-cancelled">
      {message}
    </p>
  );
}

/**
 * Inline create/edit form rendered inside the side panel (no modal). Keeps the
 * whole table-management flow on a single surface, per the product's
 * "one action per moment, no modal stacks" principle. Validation is per-field
 * (aria-invalid + helper text), not toast-only, so the user sees which field
 * failed.
 */
export function TableInlineForm({
  mode,
  table,
  hasActiveSession,
  onSave,
  onDelete,
  onCancel,
}: TableInlineFormProps) {
  const isEdit = mode === "edit";

  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [shape, setShape] = useState<TableShape>("round");
  const [seats, setSeats] = useState("4");
  const [status, setStatus] = useState<TableStatus>("available");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Sync form when the target table changes (selecting a different table while
  // the panel stays mounted).
  useEffect(() => {
    setName(table?.name ?? "");
    setNumber(table?.number != null ? String(table.number) : "");
    setShape((table?.shape as TableShape) ?? "round");
    setSeats(String(table?.seats ?? 4));
    setStatus((table?.status as TableStatus) ?? "available");
    setErrors({});
    setConfirmingDelete(false);
  }, [table?._id, table?.name, table?.number, table?.shape, table?.seats, table?.status]);

  const handleSave = useCallback(async () => {
    const parsedNumber = parseInt(number, 10);
    const parsedSeats = parseInt(seats, 10);

    const nextErrors: FieldErrors = {};
    if (!name.trim()) {
      nextErrors.name = "Ingresá un nombre para la mesa.";
    }
    if (isNaN(parsedNumber) || parsedNumber < 1) {
      nextErrors.number = "El número debe ser mayor a 0.";
    }
    if (isNaN(parsedSeats) || parsedSeats < 1 || parsedSeats > 50) {
      nextErrors.seats = "Entre 1 y 50 asientos.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        number: parsedNumber,
        shape,
        seats: parsedSeats,
        status: isEdit ? status : undefined,
      });
    } catch {
      // parent toasts the error
    } finally {
      setSaving(false);
    }
  }, [name, number, shape, seats, status, isEdit, onSave]);

  const handleDelete = useCallback(async () => {
    if (!table || !onDelete) return;
    if (hasActiveSession) {
      toast.error("Cerrá la sesión activa primero");
      return;
    }
    setDeleting(true);
    try {
      await onDelete(table._id);
      toast.success(`Mesa "${table.name}" eliminada`);
    } catch {
      // parent toasts the error
    } finally {
      setDeleting(false);
    }
  }, [table, onDelete, hasActiveSession]);

  const busy = saving || deleting;

  return (
    <form
      className="flex h-full flex-col"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void handleSave();
      }}
    >
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="table-name">Nombre</Label>
          <Input
            id="table-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            placeholder="Mesa 1"
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "table-name-error" : undefined}
          />
          <FieldError id="table-name-error" message={errors.name} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="table-number">Número</Label>
            <Input
              id="table-number"
              type="number"
              min={1}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                if (errors.number)
                  setErrors((p) => ({ ...p, number: undefined }));
              }}
              aria-invalid={errors.number ? true : undefined}
              aria-describedby={errors.number ? "table-number-error" : undefined}
            />
            <FieldError id="table-number-error" message={errors.number} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="table-seats">Asientos</Label>
            <Input
              id="table-seats"
              type="number"
              min={1}
              max={50}
              value={seats}
              onChange={(e) => {
                setSeats(e.target.value);
                if (errors.seats) setErrors((p) => ({ ...p, seats: undefined }));
              }}
              aria-invalid={errors.seats ? true : undefined}
              aria-describedby={errors.seats ? "table-seats-error" : undefined}
            />
            <FieldError id="table-seats-error" message={errors.seats} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="table-shape">Forma</Label>
          <Select value={shape} onValueChange={(v) => setShape(v as TableShape)}>
            <SelectTrigger id="table-shape" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SHAPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isEdit && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="table-status">Estado</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as TableStatus)}
            >
              <SelectTrigger id="table-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {hasActiveSession && (
              <p className="text-xs text-muted-foreground">
                Esta mesa tiene una sesión activa. Cerrala desde el modo en vivo
                antes de eliminarla.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Sticky footer actions */}
      <div className="border-t border-border px-5 py-4">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="flex-1"
            onClick={onCancel}
            disabled={busy}
          >
            Cancelar
          </Button>
          <Button type="submit" size="touch" className="flex-1" disabled={busy}>
            {saving ? "Guardando…" : isEdit ? "Guardar" : "Crear mesa"}
          </Button>
        </div>
        {isEdit && onDelete && !confirmingDelete && (
          <Button
            type="button"
            variant="destructive"
            size="touch"
            className="mt-2 w-full"
            onClick={() => setConfirmingDelete(true)}
            disabled={busy || hasActiveSession}
          >
            <Trash2 className="size-4" />
            Eliminar mesa
          </Button>
        )}

        {isEdit && onDelete && confirmingDelete && (
          <div className="mt-2 rounded-[10px] border border-status-cancelled/30 bg-status-cancelled-light/50 p-3">
            <p className="mb-2 text-sm font-medium text-foreground">
              ¿Eliminar &ldquo;{table?.name}&rdquo;? No se puede deshacer.
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="flex-1"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="touch"
                className="flex-1"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Eliminando…" : "Sí, eliminar"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
