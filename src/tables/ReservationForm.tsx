import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Label } from "@/shared/ui/label";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ReservationFormProps {
  open: boolean;
  onClose: () => void;
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
  reservation?: Doc<"reservations"> | null; // edit mode when provided
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function todayString(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

const SOURCE_LABELS: Record<string, string> = {
  phone: "Teléfono",
  walk_in: "Walk-in",
  app: "App",
};

// ---------------------------------------------------------------------------
// ReservationForm
// ---------------------------------------------------------------------------

export function ReservationForm({
  open,
  onClose,
  vendorId,
  branchId,
  reservation,
}: ReservationFormProps) {
  const isEdit = reservation !== null && reservation !== undefined;

  const tables = useQuery(api.tables.listByVendor, { vendorId, branchId });
  const createMutation = useMutation(api.reservations.create);
  const updateMutation = useMutation(api.reservations.update);

  // ── Form state ──
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [date, setDate] = useState(todayString());
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState<string>("phone");
  const [tableId, setTableId] = useState<string>("__any__");
  const [submitting, setSubmitting] = useState(false);

  // ── Populate on edit ──
  useEffect(() => {
    if (isEdit && reservation) {
      setCustomerName(reservation.customerName);
      setCustomerPhone(reservation.customerPhone ?? "");
      setPartySize(String(reservation.partySize));
      setDate(reservation.date);
      setTime(reservation.time);
      setNotes(reservation.notes ?? "");
      setSource(reservation.source);
      setTableId(reservation.tableId ?? "__any__");
    }
  }, [isEdit, reservation, open]);

  // ── Reset on close/create ──
  useEffect(() => {
    if (!open) return;
    if (!isEdit) {
      setCustomerName("");
      setCustomerPhone("");
      setPartySize("2");
      setDate(todayString());
      setTime("");
      setNotes("");
      setSource("phone");
      setTableId("__any__");
    }
  }, [open, isEdit]);

  // ── Submit ──
  const handleSubmit = useCallback(async () => {
    // Validation
    if (!customerName.trim()) {
      toast.error("El nombre del cliente es obligatorio");
      return;
    }
    const size = Number(partySize);
    if (isNaN(size) || size < 1) {
      toast.error("Ingresa una cantidad de personas válida");
      return;
    }
    if (!date) {
      toast.error("La fecha es obligatoria");
      return;
    }
    if (!time) {
      toast.error("El horario es obligatorio");
      return;
    }

    setSubmitting(true);

    try {
      const resolvedTableId =
        tableId === "__any__" ? undefined : (tableId as Id<"tables">);

      if (isEdit && reservation) {
        const result = await updateMutation({
          reservationId: reservation._id,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim() || undefined,
          partySize: size,
          date,
          time,
          notes: notes.trim() || undefined,
          source: source as "app" | "phone" | "walk_in",
          tableId: resolvedTableId,
        });

        if (result?.warnings?.length) {
          for (const w of result.warnings) {
            toast.warning(w);
          }
        }
        toast.success("Reserva actualizada");
      } else {
        const result = await createMutation({
          vendorId,
          branchId,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim() || undefined,
          partySize: size,
          date,
          time,
          notes: notes.trim() || undefined,
          source: source as "app" | "phone" | "walk_in",
          tableId: resolvedTableId,
        });

        if (result?.warnings?.length) {
          for (const w of result.warnings) {
            toast.warning(w);
          }
        }
        toast.success("Reserva creada");
      }

      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Error al guardar la reserva";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }, [
    customerName,
    customerPhone,
    partySize,
    date,
    time,
    notes,
    source,
    tableId,
    vendorId,
    isEdit,
    reservation,
    createMutation,
    updateMutation,
    onClose,
  ]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar reserva" : "Nueva reserva"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Modifica los datos de la reserva existente."
              : "Completa los datos para crear una nueva reserva."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          {/* Customer name */}
          <div className="space-y-1.5">
            <Label htmlFor="rf-customer">Nombre del cliente *</Label>
            <Input
              id="rf-customer"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Ej: Juan Pérez"
            />
          </div>

          {/* Customer phone */}
          <div className="space-y-1.5">
            <Label htmlFor="rf-phone">Teléfono</Label>
            <Input
              id="rf-phone"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Ej: +54 11 1234-5678"
              type="tel"
            />
          </div>

          {/* Party size */}
          <div className="space-y-1.5">
            <Label htmlFor="rf-party">Personas *</Label>
            <Input
              id="rf-party"
              value={partySize}
              onChange={(e) => setPartySize(e.target.value)}
              type="number"
              min={1}
              max={50}
            />
          </div>

          {/* Date + Time — side by side */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rf-date">Fecha *</Label>
              <Input
                id="rf-date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                type="date"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rf-time">Horario *</Label>
              <Input
                id="rf-time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                type="time"
              />
            </div>
          </div>

          {/* Table select */}
          <div className="space-y-1.5">
            <Label htmlFor="rf-table">Mesa</Label>
            <Select value={tableId} onValueChange={(v) => setTableId(v ?? "")}>
              <SelectTrigger id="rf-table" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__any__">Cualquier mesa</SelectItem>
                {tables?.map((t) => (
                  <SelectItem key={t._id} value={t._id}>
                    {t.name} ({t.seats} asientos)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Source */}
          <div className="space-y-1.5">
            <Label htmlFor="rf-source">Origen</Label>
            <Select value={source} onValueChange={(v) => setSource(v ?? "")}>
              <SelectTrigger id="rf-source" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SOURCE_LABELS).map(([val, label]) => (
                  <SelectItem key={val} value={val}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="rf-notes">Notas</Label>
            <textarea
              id="rf-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alguna preferencia, alergia, etc."
              rows={3}
              className="w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting
              ? "Guardando..."
              : isEdit
                ? "Actualizar"
                : "Crear reserva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
