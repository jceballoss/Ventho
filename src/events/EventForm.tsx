import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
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
import { CalendarPlus, Upload, X } from "lucide-react";

type EventDoc = Doc<"events">;

export function EventForm({
  productoraId,
  event,
  open,
  onOpenChange,
}: {
  productoraId: Id<"vendors">;
  event?: EventDoc | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const createEvent = useMutation(api.events.create);
  const updateEvent = useMutation(api.events.update);
  const generateUploadUrl = useMutation(api.events.generateUploadUrl);
  const isEditing = !!event;

  const currentLogoUrl = useQuery(
    api.events.getLogoUrl,
    isEditing && event ? { eventId: event._id } : "skip",
  );

  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [address, setAddress] = useState("");
  const [attendees, setAttendees] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Logo state
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [removingLogo, setRemovingLogo] = useState(false);

  // Hydrate the form whenever the dialog opens or the target event changes.
  useEffect(() => {
    if (!open) return;
    setName(event?.name ?? "");
    setStartsAt(event ? toDatetimeLocalValue(event.startsAt) : "");
    setAddress(event?.address ?? "");
    setAttendees(
      event?.expectedAttendees != null ? String(event.expectedAttendees) : "",
    );
    setLogoFile(null);
    setLogoPreview(null);
    setRemovingLogo(false);
    if (logoInputRef.current) logoInputRef.current.value = "";
  }, [open, event]);

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("El archivo debe ser una imagen");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("La imagen no puede superar 5MB");
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setRemovingLogo(false);
  };

  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setRemovingLogo(true);
    if (logoInputRef.current) logoInputRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !startsAt) {
      toast.error("Completa nombre, fecha y dirección");
      return;
    }
    const startsAtMs = new Date(startsAt).getTime();
    if (Number.isNaN(startsAtMs)) {
      toast.error("Fecha inválida");
      return;
    }
    const expectedAttendees = attendees.trim()
      ? Math.max(0, Math.round(Number(attendees)))
      : undefined;
    if (expectedAttendees !== undefined && Number.isNaN(expectedAttendees)) {
      toast.error("La cantidad de asistentes debe ser un número");
      return;
    }

    setSubmitting(true);
    try {
      // Upload the logo first (if a new one was picked).
      let logoStorageId: Id<"_storage"> | undefined;
      if (logoFile) {
        const uploadUrl = await generateUploadUrl();
        const result = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": logoFile.type },
          body: logoFile,
        });
        const json = await result.json();
        logoStorageId = json.storageId as Id<"_storage">;
      }

      if (isEditing && event) {
        await updateEvent({
          eventId: event._id,
          name: name.trim(),
          startsAt: startsAtMs,
          address: address.trim(),
          expectedAttendees,
          logoStorageId,
          removeLogo: removingLogo ? true : undefined,
        });
        toast.success("Evento actualizado");
      } else {
        await createEvent({
          productoraId,
          name: name.trim(),
          startsAt: startsAtMs,
          address: address.trim(),
          expectedAttendees,
          logoStorageId,
        });
        toast.success("Evento creado");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Editar evento" : "Nuevo evento"}</DialogTitle>
          <DialogDescription>
            Datos básicos del evento. Más adelante podrás sumar más campos.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="event-name">Nombre del evento</Label>
            <Input
              id="event-name"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Festival de food trucks"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Logo del evento (opcional)</Label>
            <div className="flex items-center gap-3">
              {(logoPreview || currentLogoUrl) && !removingLogo ? (
                <div className="relative size-16 overflow-hidden rounded-lg border">
                  <img
                    src={logoPreview ?? currentLogoUrl!}
                    alt="Logo del evento"
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    aria-label="Quitar logo"
                    className="absolute -right-1 -top-1 rounded-full bg-destructive p-0.5 text-destructive-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => logoInputRef.current?.click()}
              >
                <Upload className="size-4" />
                {logoPreview || currentLogoUrl ? "Cambiar logo" : "Subir logo"}
              </Button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoSelect}
                className="hidden"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-date">Fecha y hora</Label>
            <Input
              id="event-date"
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-address">Dirección</Label>
            <Input
              id="event-address"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Av. Siempre Viva 742, CABA"
              className="h-10"
            />
            <p className="text-xs text-muted-foreground">
              Por ahora texto libre. Pronto sumamos autocompletado de Google Maps.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-attendees">Asistentes aprox. (opcional)</Label>
            <Input
              id="event-attendees"
              type="number"
              min={0}
              inputMode="numeric"
              value={attendees}
              onChange={(e) => setAttendees(e.target.value)}
              placeholder="500"
              className="h-10"
            />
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
              <CalendarPlus className="size-4" />
              {submitting
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Crear evento"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
