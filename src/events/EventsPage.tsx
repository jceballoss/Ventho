import { useState } from "react";
import { useNavigate } from "react-router";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { toast } from "sonner";
import { useActiveVendor } from "@/shared/hooks/useActiveVendor";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { EventForm } from "@/events/EventForm";
import { EventProveedoresDialog } from "@/events/EventProveedoresDialog";
import { formatDateTime } from "@/lib/utils";
import {
  CalendarDays,
  CalendarPlus,
  MapPin,
  Map,
  Users2,
  Store,
  Pencil,
  Trash2,
} from "lucide-react";

type EventDoc = Doc<"events">;

export function EventsPage() {
  const navigate = useNavigate();
  const { vendor, isLoading } = useActiveVendor();

  const events = useQuery(
    api.events.listByProductora,
    vendor && vendor.vendorType === "productora"
      ? { productoraId: vendor._id }
      : "skip",
  );
  const removeEvent = useMutation(api.events.remove);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EventDoc | null>(null);
  const [proveedoresFor, setProveedoresFor] = useState<EventDoc | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (!vendor || vendor.vendorType !== "productora") {
    return (
      <div className="py-16 text-center">
        <h2 className="text-xl font-semibold">Solo para productoras</h2>
        <p className="mt-1 text-muted-foreground">
          La gestión de eventos está disponible para negocios de tipo productora.
        </p>
      </div>
    );
  }

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (event: EventDoc) => {
    setEditing(event);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await removeEvent({ eventId: deleteTarget._id });
      toast.success("Evento eliminado");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar");
    } finally {
      setDeleting(false);
    }
  };

  const isEmpty = events !== undefined && events.length === 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Eventos</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Crea y gestiona los eventos de {vendor.name}.
          </p>
        </div>
        <Button size="lg" onClick={openCreate}>
          <CalendarPlus className="size-4" />
          Nuevo evento
        </Button>
      </div>

      {events === undefined ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
        </div>
      ) : isEmpty ? (
        <EmptyState onCreate={openCreate} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {events.map((event) => (
            <li
              key={event._id}
              className="flex flex-col rounded-[14px] border border-border bg-card p-4 shadow-(--shadow-rest)"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-tight">{event.name}</h3>
                <div className="flex shrink-0 gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Editar evento"
                    onClick={() => openEdit(event)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Eliminar evento"
                    onClick={() => setDeleteTarget(event)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>

              <dl className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CalendarDays className="size-4 shrink-0" />
                  <span className="capitalize">{formatDateTime(event.startsAt)}</span>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="size-4 shrink-0 mt-0.5" />
                  <span>{event.address}</span>
                </div>
                {event.expectedAttendees != null && (
                  <div className="flex items-center gap-2">
                    <Users2 className="size-4 shrink-0" />
                    <span>{event.expectedAttendees} asistentes aprox.</span>
                  </div>
                )}
              </dl>

              <div className="mt-4 flex flex-col gap-2 border-t border-border pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setProveedoresFor(event)}
                >
                  <Store className="size-4" />
                  Proveedores
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  className="w-full"
                  onClick={() => navigate(`/dashboard/events/${event._id}/map`)}
                >
                  <Map className="size-4" />
                  Mapa del evento
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <EventForm
        productoraId={vendor._id}
        event={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      {proveedoresFor && (
        <EventProveedoresDialog
          productoraId={vendor._id}
          eventId={proveedoresFor._id}
          eventName={proveedoresFor.name}
          open={proveedoresFor !== null}
          onOpenChange={(open) => {
            if (!open) setProveedoresFor(null);
          }}
        />
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar evento</DialogTitle>
            <DialogDescription>
              Se eliminará{" "}
              <span className="font-medium text-foreground">
                {deleteTarget?.name}
              </span>{" "}
              y sus proveedores asignados. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Volver
            </Button>
            <Button
              variant="destructive"
              size="lg"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Eliminando..." : "Eliminar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <CalendarDays className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">Todavía no hay eventos</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Crea tu primer evento con los datos básicos y empieza a sumar proveedores.
      </p>
      <Button size="lg" className="mt-5" onClick={onCreate}>
        <CalendarPlus className="size-4" />
        Nuevo evento
      </Button>
    </div>
  );
}
