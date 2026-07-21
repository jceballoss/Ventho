import { useState } from "react";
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
import { Check, Plus, Store, X } from "lucide-react";

export function EventProveedoresDialog({
  productoraId,
  eventId,
  eventName,
  open,
  onOpenChange,
}: {
  productoraId: Id<"vendors">;
  eventId: Id<"events">;
  eventName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const allProveedores = useQuery(
    api.proveedores.listByProductora,
    open ? { productoraId } : "skip",
  );
  const linked = useQuery(
    api.proveedores.listForEvent,
    open ? { eventId } : "skip",
  );
  const linkToEvent = useMutation(api.proveedores.linkToEvent);
  const unlinkFromEvent = useMutation(api.proveedores.unlinkFromEvent);
  const [busyId, setBusyId] = useState<string | null>(null);

  const linkedIds = new Set((linked ?? []).map((l) => l.vendorId));

  const handleToggle = async (proveedorVendorId: Id<"vendors">) => {
    setBusyId(proveedorVendorId);
    try {
      if (linkedIds.has(proveedorVendorId)) {
        await unlinkFromEvent({ eventId, proveedorVendorId });
      } else {
        await linkToEvent({ eventId, proveedorVendorId });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar");
    } finally {
      setBusyId(null);
    }
  };

  const proveedores = allProveedores ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Proveedores del evento</DialogTitle>
          <DialogDescription>
            Elige qué proveedores operan en{" "}
            <span className="font-medium text-foreground">{eventName}</span>.
          </DialogDescription>
        </DialogHeader>

        {allProveedores === undefined ? (
          <div className="flex items-center justify-center py-10">
            <div className="size-7 animate-spin rounded-full border-2 border-border border-b-primary" />
          </div>
        ) : proveedores.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-border bg-card px-6 py-10 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <Store className="size-5" />
            </span>
            <p className="mt-3 text-sm text-muted-foreground">
              Todavía no creaste proveedores. Créalos en la sección Proveedores
              para poder asignarlos.
            </p>
          </div>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {proveedores.map((p) => {
              const isLinked = linkedIds.has(p.vendorId);
              const busy = busyId === p.vendorId;
              return (
                <li
                  key={p.vendorId}
                  className="flex items-center gap-3 rounded-[12px] border border-border bg-card p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {p.status === "pending"
                        ? "Invitación pendiente"
                        : (p.ownerEmail ?? "Activo")}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant={isLinked ? "outline" : "default"}
                    size="sm"
                    disabled={busy}
                    onClick={() => handleToggle(p.vendorId)}
                  >
                    {isLinked ? (
                      <>
                        <X className="size-4" />
                        Quitar
                      </>
                    ) : (
                      <>
                        <Plus className="size-4" />
                        Asignar
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-muted-foreground">
            {(linked ?? []).length} asignado(s)
          </span>
          <Button size="lg" onClick={() => onOpenChange(false)}>
            <Check className="size-4" />
            Listo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
