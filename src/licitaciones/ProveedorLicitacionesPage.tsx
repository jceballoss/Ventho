import { useState } from "react";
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
  DialogFooter,
} from "@/shared/ui/dialog";
import { cn, formatDateTime } from "@/lib/utils";
import { Megaphone, CalendarDays, Clock, Building2, Send } from "lucide-react";

type ApplicationStatus = "pending" | "accepted" | "rejected";

type OportunidadRow = {
  _id: Id<"licitaciones">;
  title?: string;
  body: string;
  deadline?: number;
  publishedAt?: number;
  isOpen: boolean;
  productoraName: string;
  eventName: string;
  eventStartsAt?: number;
  applied: boolean;
  myApplicationStatus: ApplicationStatus | null;
};

const STATUS_BADGE: Record<ApplicationStatus, { label: string; cls: string }> = {
  pending: {
    label: "Postulado",
    cls: "bg-secondary text-muted-foreground border-border",
  },
  accepted: {
    label: "Aceptado",
    cls: "bg-status-ready/10 text-status-ready border-status-ready/30",
  },
  rejected: {
    label: "Rechazado",
    cls: "bg-status-cancelled/10 text-status-cancelled border-status-cancelled/30",
  },
};

function StatusBadge({ status }: { status: ApplicationStatus }) {
  const { label, cls } = STATUS_BADGE[status];
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center justify-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
        cls,
      )}
    >
      {label}
    </span>
  );
}

function oportunidadTitle(o: OportunidadRow): string {
  return o.title ?? o.eventName;
}

export function ProveedorLicitacionesPage() {
  const { vendor, isLoading } = useActiveVendor();

  const oportunidades = useQuery(
    api.licitaciones.listOpenForProveedor,
    vendor && vendor.vendorType !== "productora"
      ? { proveedorVendorId: vendor._id }
      : "skip",
  );
  const apply = useMutation(api.licitaciones.applyAsProveedor);

  const [selectedId, setSelectedId] = useState<Id<"licitaciones"> | null>(null);
  const [applyTarget, setApplyTarget] = useState<OportunidadRow | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (!vendor || vendor.vendorType === "productora") {
    return (
      <div className="py-16 text-center">
        <h2 className="text-xl font-semibold">Solo para proveedores</h2>
        <p className="mt-1 text-muted-foreground">
          Las licitaciones están disponibles para comercios proveedores.
        </p>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (!applyTarget) return;
    setSubmitting(true);
    try {
      await apply({
        proveedorVendorId: vendor._id,
        licitacionId: applyTarget._id,
        message: message.trim() || undefined,
      });
      toast.success("¡Postulación enviada!");
      setApplyTarget(null);
      setMessage("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo postular");
    } finally {
      setSubmitting(false);
    }
  };

  const list = (oportunidades ?? []) as OportunidadRow[];
  const selected =
    list.find((o) => o._id === selectedId) ?? list[0] ?? null;

  return (
    <div className="flex flex-col gap-5 min-h-0 h-[calc(100vh-7rem)]">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Licitaciones</h1>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
          Licitaciones abiertas a las que puedes postularte.
        </p>
      </div>

      {oportunidades === undefined ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[38%_1fr] gap-4 flex-1 min-h-0">
          {/* List panel */}
          <section className="flex min-h-0 flex-col rounded-xl border bg-card shadow-rest">
            <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="text-base font-semibold">Abiertas</h2>
              <span className="inline-flex min-h-6 items-center justify-center rounded-full border bg-card px-2.5 text-xs font-medium text-muted-foreground tabular-nums">
                {list.length}
              </span>
            </header>
            <div className="flex flex-col gap-2.5 overflow-y-auto p-3">
              {list.map((o) => {
                const isSelected = selected?._id === o._id;
                return (
                  <button
                    key={o._id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(o._id)}
                    className={cn(
                      "grid w-full gap-2 rounded-lg border bg-card p-3 text-left transition-shadow",
                      isSelected
                        ? "border-[1.5px] border-primary shadow-[0_0_0_3px_rgba(194,54,40,0.14),var(--shadow-lift)]"
                        : "border-border shadow-rest hover:shadow-lift",
                    )}
                  >
                    <h3 className="text-[15px] font-semibold leading-tight text-foreground">
                      {oportunidadTitle(o)}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="size-3.5 shrink-0" />
                        {o.productoraName}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3.5 shrink-0" />
                        {o.eventName}
                      </span>
                    </div>
                    {(o.deadline != null || o.myApplicationStatus) && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {o.deadline != null ? (
                          <span className="inline-flex min-h-6 items-center gap-1.5 rounded-full border bg-secondary/50 px-2.5 text-xs font-medium text-muted-foreground capitalize">
                            <Clock className="size-3.5 shrink-0" />
                            Cierra: {formatDateTime(o.deadline)}
                          </span>
                        ) : (
                          <span />
                        )}
                        {o.myApplicationStatus && (
                          <StatusBadge status={o.myApplicationStatus} />
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Detail panel */}
          <section className="flex min-h-0 flex-col rounded-xl border bg-card shadow-rest">
            {selected && (
              <>
                <header className="border-b px-5 py-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Detalle
                  </p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
                    {oportunidadTitle(selected)}
                  </h2>
                </header>

                <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <article className="grid gap-1 rounded-lg border bg-secondary/30 p-2.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Productora
                      </p>
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
                        <Building2 className="size-4 shrink-0 text-muted-foreground" />
                        {selected.productoraName}
                      </p>
                    </article>
                    <article className="grid gap-1 rounded-lg border bg-secondary/30 p-2.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Evento
                      </p>
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground capitalize">
                        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                        {selected.eventName}
                        {selected.eventStartsAt != null &&
                          ` · ${formatDateTime(selected.eventStartsAt)}`}
                      </p>
                    </article>
                    <article className="grid gap-1 rounded-lg border bg-secondary/30 p-2.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Cierre
                      </p>
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground capitalize">
                        <Clock className="size-4 shrink-0 text-muted-foreground" />
                        {selected.deadline != null
                          ? formatDateTime(selected.deadline)
                          : "Sin fecha de cierre"}
                      </p>
                    </article>
                  </div>

                  <section className="grid gap-2">
                    <h3 className="text-base font-semibold text-foreground">
                      Descripción
                    </h3>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                      {selected.body}
                    </p>
                  </section>
                </div>

                <footer className="flex items-center justify-end gap-3 border-t px-5 py-4">
                  {selected.applied ? (
                    <>
                      <span className="text-sm text-muted-foreground">
                        Ya te postulaste
                      </span>
                      {selected.myApplicationStatus && (
                        <StatusBadge status={selected.myApplicationStatus} />
                      )}
                    </>
                  ) : !selected.isOpen ? (
                    <span className="text-sm text-muted-foreground">Cerrada</span>
                  ) : (
                    <Button
                      size="touch"
                      className="hover:bg-primary/90"
                      onClick={() => {
                        setMessage("");
                        setApplyTarget(selected);
                      }}
                    >
                      <Send className="size-4" /> Postularme
                    </Button>
                  )}
                </footer>
              </>
            )}
          </section>
        </div>
      )}

      {/* Postular dialog */}
      <Dialog
        open={applyTarget !== null}
        onOpenChange={(open) => {
          if (!open && !submitting) setApplyTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Postularme</DialogTitle>
            <DialogDescription>
              Te postularás a{" "}
              <span className="font-medium text-foreground">
                {applyTarget ? oportunidadTitle(applyTarget) : ""}
              </span>
              {applyTarget ? ` de ${applyTarget.productoraName}` : ""}.
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            placeholder="Cuéntale a la productora por qué eres la mejor opción (opcional)"
            className="min-h-24 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <DialogFooter>
            <Button
              variant="outline"
              size="touch"
              onClick={() => setApplyTarget(null)}
              disabled={submitting}
            >
              Volver
            </Button>
            <Button
              size="touch"
              className="hover:bg-primary/90"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? "Enviando..." : "Enviar postulación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Megaphone className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">No hay licitaciones</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Cuando una productora publique una licitación, la verás aquí para
        postularte.
      </p>
    </div>
  );
}
