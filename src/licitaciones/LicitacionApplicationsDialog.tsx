import { useState } from "react";
import { useQuery, useMutation, useAction } from "@/lib/convex";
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
import { Check, X, UserPlus, Store } from "lucide-react";

const fieldClasses =
  "flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Application = {
  _id: Id<"licitacionApplications">;
  proveedorVendorId?: Id<"vendors">;
  proveedorName: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  companyName?: string;
  message?: string;
  status: "pending" | "accepted" | "rejected";
  rejectionReason?: string;
  source: "self" | "manual" | "public";
};

function AppStatusBadge({ status }: { status: Application["status"] }) {
  const map = {
    pending: { label: "Pendiente", cls: "bg-secondary text-muted-foreground" },
    accepted: {
      label: "Aceptada",
      cls: "bg-(--status-ready-light) text-(--status-ready)",
    },
    rejected: {
      label: "Rechazada",
      cls: "bg-destructive/10 text-destructive",
    },
  } as const;
  const { label, cls } = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      {label}
    </span>
  );
}

export function LicitacionApplicationsDialog({
  productoraId,
  licitacionId,
  licitacionTitle,
  open,
  onOpenChange,
}: {
  productoraId: Id<"vendors">;
  licitacionId: Id<"licitaciones">;
  licitacionTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const applications = useQuery(
    api.licitaciones.listApplications,
    open ? { licitacionId } : "skip",
  );
  const proveedores = useQuery(
    api.proveedores.listByProductora,
    open ? { productoraId } : "skip",
  );
  const accept = useMutation(api.licitaciones.acceptApplication);
  const reject = useMutation(api.licitaciones.rejectApplication);
  const addManual = useMutation(api.licitaciones.addManualApplication);
  const convertToProveedor = useAction(
    api.proveedores.convertApplicationToProveedor,
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Application | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Manual add form
  const [selectedProveedor, setSelectedProveedor] = useState("");
  const [manualMessage, setManualMessage] = useState("");
  const [adding, setAdding] = useState(false);

  const apps = (applications ?? []) as Application[];
  const appliedIds = new Set(
    apps
      .map((a) => a.proveedorVendorId)
      .filter((id): id is Id<"vendors"> => id != null),
  );
  const availableProveedores = (proveedores ?? []).filter(
    (p) => !appliedIds.has(p.vendorId),
  );

  const handleAccept = async (app: Application) => {
    setBusyId(app._id);
    try {
      await accept({ applicationId: app._id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo aceptar");
    } finally {
      setBusyId(null);
    }
  };

  const handleConvert = async (app: Application) => {
    setConvertingId(app._id);
    try {
      const result = await convertToProveedor({ applicationId: app._id });
      toast.success(
        result.status === "added"
          ? "Proveedor agregado (ya tenía cuenta en Ventho)"
          : "Proveedor creado e invitado por email",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo convertir");
    } finally {
      setConvertingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setBusyId(rejectTarget._id);
    try {
      await reject({
        applicationId: rejectTarget._id,
        reason: rejectReason.trim() || undefined,
      });
      setRejectTarget(null);
      setRejectReason("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo rechazar");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProveedor) {
      toast.error("Elige un proveedor");
      return;
    }
    setAdding(true);
    try {
      await addManual({
        licitacionId,
        proveedorVendorId: selectedProveedor as Id<"vendors">,
        message: manualMessage.trim() || undefined,
      });
      toast.success("Postulación agregada");
      setSelectedProveedor("");
      setManualMessage("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo agregar");
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Postulaciones</DialogTitle>
            <DialogDescription>
              Gestiona las postulaciones de{" "}
              <span className="font-medium text-foreground">{licitacionTitle}</span>.
            </DialogDescription>
          </DialogHeader>

          {/* Manual add */}
          <form
            onSubmit={handleAddManual}
            className="rounded-[12px] border border-border bg-secondary/40 p-3"
          >
            <p className="mb-2 text-sm font-medium">Agregar postulación manual</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedProveedor}
                onChange={(e) => setSelectedProveedor(e.target.value)}
                className={`${fieldClasses} h-10 sm:flex-1`}
                disabled={proveedores === undefined}
              >
                <option value="">
                  {proveedores === undefined
                    ? "Cargando..."
                    : availableProveedores.length === 0
                      ? "No hay proveedores disponibles"
                      : "Elige un proveedor"}
                </option>
                {availableProveedores.map((p) => (
                  <option key={p.vendorId} value={p.vendorId}>
                    {p.name}
                  </option>
                ))}
              </select>
              <Button type="submit" size="default" disabled={adding}>
                <UserPlus className="size-4" />
                {adding ? "Agregando..." : "Agregar"}
              </Button>
            </div>
            <input
              type="text"
              value={manualMessage}
              onChange={(e) => setManualMessage(e.target.value)}
              placeholder="Nota (opcional)"
              className={`${fieldClasses} mt-2 h-9`}
            />
          </form>

          {/* Applications list */}
          {applications === undefined ? (
            <div className="flex items-center justify-center py-10">
              <div className="size-7 animate-spin rounded-full border-2 border-border border-b-primary" />
            </div>
          ) : apps.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Todavía no hay postulaciones.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {apps.map((app) => (
                <li
                  key={app._id}
                  className="rounded-[12px] border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">
                          {app.proveedorName}
                        </span>
                        {app.source === "manual" && (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            Manual
                          </span>
                        )}
                        {app.source === "public" && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                            Web pública
                          </span>
                        )}
                      </div>
                      {app.contactEmail && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {app.contactEmail}
                          {app.contactPhone ? ` · ${app.contactPhone}` : ""}
                        </p>
                      )}
                      {app.message && (
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {app.message}
                        </p>
                      )}
                      {app.status === "rejected" && app.rejectionReason && (
                        <p className="mt-0.5 text-xs text-destructive">
                          Motivo: {app.rejectionReason}
                        </p>
                      )}
                    </div>
                    <AppStatusBadge status={app.status} />
                  </div>

                  <div className="mt-2 flex flex-wrap justify-end gap-2">
                    {app.source === "public" && app.proveedorVendorId == null && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={convertingId === app._id}
                        onClick={() => handleConvert(app)}
                        className="mr-auto"
                      >
                        <Store className="size-4" />
                        {convertingId === app._id
                          ? "Convirtiendo..."
                          : "Convertir en proveedor"}
                      </Button>
                    )}
                    {app.status !== "accepted" && (
                      <Button
                        variant="default"
                        size="sm"
                        disabled={busyId === app._id}
                        onClick={() => handleAccept(app)}
                      >
                        <Check className="size-4" />
                        Aceptar
                      </Button>
                    )}
                    {app.status !== "rejected" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === app._id}
                        onClick={() => {
                          setRejectReason("");
                          setRejectTarget(app);
                        }}
                        className="text-destructive hover:text-destructive"
                      >
                        <X className="size-4" />
                        Rechazar
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject reason */}
      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(o) => {
          if (!o) setRejectTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rechazar postulación</DialogTitle>
            <DialogDescription>
              Indica el motivo del rechazo de{" "}
              <span className="font-medium text-foreground">
                {rejectTarget?.proveedorName}
              </span>{" "}
              (opcional).
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
            placeholder="Ej: ya cubrimos ese rubro, no cumple requisitos..."
            className={`${fieldClasses} resize-y min-h-20`}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              onClick={() => setRejectTarget(null)}
            >
              Volver
            </Button>
            <Button
              variant="destructive"
              size="lg"
              disabled={busyId === rejectTarget?._id}
              onClick={handleConfirmReject}
            >
              Rechazar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
