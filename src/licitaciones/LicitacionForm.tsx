import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { toDatetimeLocalValue } from "@/lib/utils";
import { Save } from "lucide-react";

export type LicitacionDraft = {
  _id: Id<"licitaciones">;
  eventId: Id<"events">;
  title?: string;
  body: string;
  deadline?: number;
};

const fieldClasses =
  "flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function LicitacionForm({
  productoraId,
  licitacion,
  open,
  onOpenChange,
}: {
  productoraId: Id<"vendors">;
  licitacion?: LicitacionDraft | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const events = useQuery(
    api.events.listByProductora,
    open ? { productoraId } : "skip",
  );
  const create = useMutation(api.licitaciones.create);
  const update = useMutation(api.licitaciones.update);
  const isEditing = !!licitacion;

  const [eventId, setEventId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [deadline, setDeadline] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEventId(licitacion?.eventId ?? "");
    setTitle(licitacion?.title ?? "");
    setBody(licitacion?.body ?? "");
    setDeadline(
      licitacion?.deadline != null
        ? toDatetimeLocalValue(licitacion.deadline)
        : "",
    );
  }, [open, licitacion]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId) {
      toast.error("Elige un evento");
      return;
    }
    if (!body.trim()) {
      toast.error("Escribe el contenido de la licitación");
      return;
    }
    let deadlineMs: number | null = null;
    if (deadline) {
      deadlineMs = new Date(deadline).getTime();
      if (Number.isNaN(deadlineMs)) {
        toast.error("Tiempo límite inválido");
        return;
      }
    }
    setSubmitting(true);
    try {
      if (isEditing && licitacion) {
        await update({
          licitacionId: licitacion._id,
          eventId: eventId as Id<"events">,
          title: title.trim() || undefined,
          body,
          deadline: deadlineMs,
        });
        toast.success("Licitación actualizada");
      } else {
        await create({
          productoraId,
          eventId: eventId as Id<"events">,
          title: title.trim() || undefined,
          body,
          deadline: deadlineMs ?? undefined,
        });
        toast.success("Borrador guardado");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSubmitting(false);
    }
  };

  const eventList = events ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar licitación" : "Nueva licitación"}
          </DialogTitle>
          <DialogDescription>
            Elige el evento e incluye el detalle que quieras para que los
            proveedores puedan postular.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lic-event">Evento</Label>
            <select
              id="lic-event"
              required
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className={`${fieldClasses} h-10`}
              disabled={events === undefined}
            >
              <option value="" disabled>
                {events === undefined
                  ? "Cargando eventos..."
                  : eventList.length === 0
                    ? "No hay eventos — crea uno primero"
                    : "Elige un evento"}
              </option>
              {eventList.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lic-title">Título (opcional)</Label>
            <Input
              id="lic-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Buscamos food trucks para festival"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lic-body">Detalle</Label>
            <textarea
              id="lic-body"
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={6}
              placeholder="Condiciones, rubros buscados, comisiones, requisitos, fechas de postulación..."
              className={`${fieldClasses} resize-y min-h-32`}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lic-deadline">Tiempo límite para postular (opcional)</Label>
            <Input
              id="lic-deadline"
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="h-10"
            />
            <p className="text-xs text-muted-foreground">
              Al vencer, la licitación se baja automáticamente y deja de recibir
              postulaciones.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" size="lg" disabled={submitting}>
              <Save className="size-4" />
              {submitting
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Guardar borrador"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
