import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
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
import { LicitacionForm, type LicitacionDraft } from "@/licitaciones/LicitacionForm";
import { LicitacionApplicationsDialog } from "@/licitaciones/LicitacionApplicationsDialog";
import { formatDateTime } from "@/lib/utils";
import {
  Gavel,
  Plus,
  Pencil,
  Trash2,
  Send,
  Undo2,
  Users2,
  CalendarDays,
  Clock,
} from "lucide-react";

type LicitacionStatus = "draft" | "published" | "closed";

type LicitacionRow = {
  _id: Id<"licitaciones">;
  title?: string;
  body: string;
  status: LicitacionStatus;
  deadline?: number;
  publishedAt?: number;
  closedAt?: number;
  createdAt: number;
  eventId: Id<"events">;
  eventName: string;
  eventStartsAt?: number;
  applicationCount: number;
};

function StatusBadge({ status }: { status: LicitacionStatus }) {
  if (status === "published") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-(--status-ready-light) px-2.5 py-0.5 text-xs font-medium text-(--status-ready)">
        <span className="size-1.5 rounded-full bg-(--status-ready)" />
        Publicada
      </span>
    );
  }
  if (status === "closed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
        Cerrada
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      Borrador
    </span>
  );
}

export function LicitacionesPage() {
  const { vendor, isLoading } = useActiveVendor();

  const licitaciones = useQuery(
    api.licitaciones.listByProductora,
    vendor && vendor.vendorType === "productora"
      ? { productoraId: vendor._id }
      : "skip",
  );
  const publish = useMutation(api.licitaciones.publish);
  const unpublish = useMutation(api.licitaciones.unpublish);
  const remove = useMutation(api.licitaciones.remove);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LicitacionDraft | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LicitacionRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [applicationsFor, setApplicationsFor] = useState<LicitacionRow | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const applicationsParam = searchParams.get("applications");

  // Deep-link from a notification: ?applications=<licitacionId> opens that
  // licitación's postulaciones panel, then clears the param so it won't reopen.
  useEffect(() => {
    if (!applicationsParam || licitaciones === undefined) return;
    const match = (licitaciones as LicitacionRow[]).find(
      (l) => l._id === applicationsParam,
    );
    if (match) {
      setApplicationsFor(match);
      setSearchParams(
        (prev) => {
          prev.delete("applications");
          return prev;
        },
        { replace: true },
      );
    }
  }, [applicationsParam, licitaciones, setSearchParams]);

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
          Las licitaciones están disponibles para negocios de tipo productora.
        </p>
      </div>
    );
  }

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (l: LicitacionRow) => {
    setEditing({
      _id: l._id,
      eventId: l.eventId,
      title: l.title,
      body: l.body,
      deadline: l.deadline,
    });
    setFormOpen(true);
  };

  const togglePublish = async (l: LicitacionRow) => {
    setBusyId(l._id);
    try {
      if (l.status === "draft") {
        await publish({ licitacionId: l._id });
        toast.success("Licitación publicada");
      } else {
        // published or closed → back to draft
        await unpublish({ licitacionId: l._id });
        toast.success(
          l.status === "closed"
            ? "Licitación reabierta como borrador"
            : "Licitación despublicada",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await remove({ licitacionId: deleteTarget._id });
      toast.success("Licitación eliminada");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar");
    } finally {
      setDeleting(false);
    }
  };

  const list = (licitaciones ?? []) as LicitacionRow[];
  const isEmpty = licitaciones !== undefined && list.length === 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Licitaciones</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Publica licitaciones para que los proveedores se postulen.
          </p>
        </div>
        <Button size="lg" onClick={openCreate}>
          <Plus className="size-4" />
          Nueva licitación
        </Button>
      </div>

      {licitaciones === undefined ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
        </div>
      ) : isEmpty ? (
        <EmptyState onCreate={openCreate} />
      ) : (
        <ul className="space-y-3">
          {list.map((l) => (
            <li
              key={l._id}
              className="rounded-[14px] border border-border bg-card p-4 shadow-(--shadow-rest)"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold leading-tight">
                      {l.title ?? l.eventName}
                    </h3>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-3.5" />
                      {l.eventName}
                      {l.eventStartsAt != null && (
                        <span className="capitalize">
                          {" · "}
                          {formatDateTime(l.eventStartsAt)}
                        </span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users2 className="size-3.5" />
                      {l.applicationCount} postulación(es)
                    </span>
                    {l.deadline != null && (
                      <span className="inline-flex items-center gap-1 capitalize">
                        <Clock className="size-3.5" />
                        Cierra: {formatDateTime(l.deadline)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Editar licitación"
                    onClick={() => openEdit(l)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Eliminar licitación"
                    onClick={() => setDeleteTarget(l)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>

              <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">
                {l.body}
              </p>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setApplicationsFor(l)}
                >
                  <Users2 className="size-4" />
                  Postulaciones
                  {l.applicationCount > 0 && (
                    <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 text-xs font-semibold">
                      {l.applicationCount}
                    </span>
                  )}
                </Button>
                <Button
                  variant={l.status === "draft" ? "default" : "outline"}
                  size="sm"
                  disabled={busyId === l._id}
                  onClick={() => togglePublish(l)}
                >
                  {l.status === "draft" ? (
                    <>
                      <Send className="size-4" />
                      Publicar
                    </>
                  ) : l.status === "published" ? (
                    <>
                      <Undo2 className="size-4" />
                      Despublicar
                    </>
                  ) : (
                    <>
                      <Undo2 className="size-4" />
                      Reabrir
                    </>
                  )}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <LicitacionForm
        productoraId={vendor._id}
        licitacion={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
      />

      {applicationsFor && (
        <LicitacionApplicationsDialog
          productoraId={vendor._id}
          licitacionId={applicationsFor._id}
          licitacionTitle={applicationsFor.title ?? applicationsFor.eventName}
          open={applicationsFor !== null}
          onOpenChange={(open) => {
            if (!open) setApplicationsFor(null);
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
            <DialogTitle>Eliminar licitación</DialogTitle>
            <DialogDescription>
              Se eliminará la licitación
              {deleteTarget?.title ? (
                <>
                  {" "}
                  <span className="font-medium text-foreground">
                    {deleteTarget.title}
                  </span>
                </>
              ) : null}{" "}
              y todas sus postulaciones. Esta acción no se puede deshacer.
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
        <Gavel className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">Sin licitaciones</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Crea una licitación para un evento y publícala cuando esté lista.
      </p>
      <Button size="lg" className="mt-5" onClick={onCreate}>
        <Plus className="size-4" />
        Nueva licitación
      </Button>
    </div>
  );
}
