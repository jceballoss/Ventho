import { useState, useCallback } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import {
  X,
  AlertTriangle,
  Phone,
  User,
  ClipboardList,
  CreditCard,
  ChefHat,
  CheckCircle2,
  Package,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
  DrawerFooter,
} from "@/shared/ui/drawer";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "./useIsDesktop";
import { SplitPaymentPanel } from "./SplitPaymentPanel";
import type { Id } from "../../convex/_generated/dataModel";

// ─── Helpers ────────────────────────────────────────────────

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

function formatTime(timestamp: number) {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Ahora";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  mercadopago: "Mercado Pago",
  transfer: "Transferencia",
};

// ─── Stage (bucket) presentation ─────────────────────────────
// Los colores/íconos se derivan del `systemBucket` de cada etapa configurada,
// de modo que el comercio puede renombrar/reordenar sus etapas libremente.

type Bucket = "created" | "paid" | "in_preparation" | "ready" | "picked_up" | "cancelled";

const BUCKET_ICON: Record<Bucket, React.ComponentType<{ className?: string }>> = {
  created: ClipboardList,
  paid: CreditCard,
  in_preparation: ChefHat,
  ready: CheckCircle2,
  picked_up: Package,
  cancelled: AlertTriangle,
};

const BUCKET_COLOR: Record<Bucket, string> = {
  created: "var(--status-new)",
  paid: "var(--status-paid)",
  in_preparation: "var(--status-preparing)",
  ready: "var(--status-ready)",
  picked_up: "var(--status-new)",
  cancelled: "var(--status-cancelled)",
};

// ─── Props ──────────────────────────────────────────────────

interface OrderDetailPanelProps {
  orderId: Id<"orders"> | null;
  open: boolean;
  onClose: () => void;
}

// ─── Main component ─────────────────────────────────────────

export function OrderDetailPanel({ orderId, open, onClose }: OrderDetailPanelProps) {
  const isDesktop = useIsDesktop();
  const order = useQuery(
    api.orders.get,
    orderId ? { orderId } : "skip",
  );
  const transition = useMutation(api.orders.transition);
  const cancel = useMutation(api.orders.cancel);

  const stages = useQuery(
    api.orderStages.listForVendor,
    order ? { vendorId: order.vendorId, branchId: order.branchId ?? undefined } : "skip",
  );
  const transitions = useQuery(
    api.orders.allowedTransitionsForOrder,
    orderId ? { orderId } : "skip",
  );

  const status = order?.status as Bucket | undefined;
  const nextStages = transitions?.next ?? [];
  const canCancel =
    status !== undefined && status !== "picked_up" && status !== "cancelled";

  const handleAdvance = useCallback(
    async (toStageId: Id<"orderStages">) => {
      if (!order) return;
      try {
        await transition({ orderId: order._id, toStageId });
        toast.success("Etapa actualizada");
        onClose();
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error al actualizar la etapa";
        toast.error(message);
      }
    },
    [order, transition, onClose],
  );

  const handleCancel = useCallback(async () => {
    if (!order) return;
    try {
      await cancel({ orderId: order._id });
      toast.success("Pedido cancelado");
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al cancelar";
      toast.error(message);
    }
  }, [order, cancel, onClose]);

  return (
    <Drawer
      open={open}
      onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}
      direction={isDesktop ? "right" : "bottom"}
      modal
    >
      <DrawerPortal>
        <DrawerOverlay className="fixed inset-0 z-40 bg-black/30
          data-open:animate-in data-open:fade-in-0 data-open:duration-100
          data-closed:animate-out data-closed:fade-out-0 data-closed:duration-100"
        />
        <DrawerContent className={cn(
          "fixed z-50 flex flex-col bg-card shadow-[var(--shadow-raised)] outline-none",
          "data-open:animate-in data-open:fade-in data-open:duration-100 data-closed:animate-out data-closed:fade-out data-closed:duration-100",
          isDesktop
            ? "inset-y-0 right-0 w-full sm:max-w-[420px] rounded-l-[14px] data-open:slide-in-from-right data-closed:slide-out-to-right"
            : "inset-x-0 bottom-0 max-h-[85vh] rounded-t-[14px] data-open:slide-in-from-bottom data-closed:slide-out-to-bottom",
        )}>
          {/* Drag handle — mobile only */}
          {!isDesktop && (
            <div className="flex justify-center pt-3 pb-1">
              <div className="h-1.5 w-12 rounded-full bg-muted" />
            </div>
          )}
          {order === undefined ? (
            <div className="flex items-center justify-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : order === null ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <h2 className="text-lg font-semibold mb-2">Pedido no encontrado</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Este pedido no existe o no tienes acceso.
              </p>
              <Button variant="outline" onClick={onClose}>
                Volver
              </Button>
            </div>
          ) : (
            <>
              {/* Header */}
              <DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-5 py-4">
                <div className="min-w-0">
                  <DrawerTitle className="text-base font-semibold text-foreground">
                    Pedido #{order.orderNumber}
                  </DrawerTitle>
                  <DrawerDescription className="text-xs text-muted-foreground mt-0.5">
                    {new Date(order._creationTime).toLocaleString("es")}
                    <span className="ml-2 opacity-60">
                      Hace {formatTime(order._creationTime)}
                    </span>
                  </DrawerDescription>
                </div>
                <DrawerClose asChild>
                  <button
                    type="button"
                    className="flex items-center justify-center size-9 rounded-[10px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors duration-150"
                    aria-label="Cerrar"
                  >
                    <X className="size-4" />
                  </button>
                </DrawerClose>
              </DrawerHeader>

              {/* Scrollable content */}
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
                {/* Vertical stage stepper (dinámico según etapas configuradas) */}
                <section aria-label="Estado del pedido">
                  <VerticalStepper
                    stages={stages ?? []}
                    currentStageId={order.stageId ?? null}
                    isCancelled={status === "cancelled"}
                  />
                  {nextStages.length > 0 && (
                    <div className="flex flex-col gap-2 mt-4">
                      {nextStages.map((stage) => (
                        <Button
                          key={stage._id}
                          className="w-full h-12 text-sm font-semibold transition-colors duration-150"
                          style={{
                            backgroundColor: BUCKET_COLOR[stage.systemBucket as Bucket],
                            color: "white",
                          }}
                          onClick={() => handleAdvance(stage._id)}
                        >
                          Avanzar a: {stage.name}
                        </Button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Products — primary content */}
                <section aria-label="Productos del pedido">
                  <h2 className="text-xs font-medium tracking-[0.02em] uppercase text-muted-foreground mb-3">
                    Productos
                  </h2>
                  <div className="space-y-2">
                    {order.items.map((item, i) => (
                      <div key={i} className="flex justify-between text-sm">
                        <span className="flex-1 mr-3">
                          <span className="font-semibold tabular-nums">{item.quantity}</span>
                          <span className="mx-1">×</span>
                          <span>{item.productName}</span>
                          {item.options && item.options.length > 0 && (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {item.options.map((o) => o.optionName).join(", ")}
                            </span>
                          )}
                          {item.notes && (
                            <span className="text-xs text-muted-foreground italic ml-1.5">
                              ({item.notes})
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums shrink-0 font-medium">
                          {formatPrice(item.subtotal)}
                        </span>
                      </div>
                    ))}

                    {/* Order note — callout style */}
                    {order.note && (
                      <div className="rounded-[10px] px-3.5 py-2.5 mt-1 border border-border bg-muted/50">
                        <span className="text-xs font-medium text-muted-foreground">Nota: </span>
                        <span className="text-sm">{order.note}</span>
                      </div>
                    )}

                    {/* Total */}
                    <div className="flex justify-between font-semibold text-base pt-3 border-t border-border">
                      <span>Total</span>
                      <span className="tabular-nums">
                        {formatPrice(order.totalAmount)}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Customer + Payment — compact, grouped */}
                <section className="rounded-[10px] border border-border bg-muted/30 p-4 space-y-3" aria-label="Información del cliente y pago">
                  {/* Customer */}
                  <div>
                    <h2 className="text-xs font-medium tracking-[0.02em] uppercase text-muted-foreground mb-2">
                      Cliente
                    </h2>
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center justify-center size-8 rounded-full bg-muted text-muted-foreground">
                        <User className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{order.pickupName}</p>
                        {order.customerPhone && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Phone className="size-3" />
                            {order.customerPhone}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="border-t border-border" />

                  {/* Payment */}
                  <div>
                    <h2 className="text-xs font-medium tracking-[0.02em] uppercase text-muted-foreground mb-2">
                      Pago
                    </h2>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Método</span>
                      <span className="font-medium">
                        {order.paymentMethod
                          ? (PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod)
                          : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm mt-1.5">
                      <span className="text-muted-foreground">Estado</span>
                      <span
                        className="text-xs font-medium px-2.5 py-1 rounded-full"
                        style={
                          order.paymentStatus === "completed"
                            ? { backgroundColor: "var(--status-ready-light)", color: "var(--status-ready)" }
                            : { backgroundColor: "var(--status-paid-light)", color: "var(--status-paid)" }
                        }
                      >
                        {order.paymentStatus === "completed" ? "Pagado" : "Pendiente"}
                      </span>
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="border-t border-border" />

                  {/* Cobro / split / propina */}
                  <SplitPaymentPanel
                    orderId={order._id}
                    vendorId={order.vendorId}
                    totalAmount={order.totalAmount}
                  />
                </section>
              </div>

              {/* Footer — cancel action */}
              {canCancel && (
                <DrawerFooter className="border-t border-border px-5 py-3">
                  <CancelConfirmation onConfirm={handleCancel} />
                </DrawerFooter>
              )}
            </>
          )}
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}

// ─── Vertical Stepper ───────────────────────────────────────

type StageLite = {
  _id: Id<"orderStages">;
  name: string;
  systemBucket: string;
  sortOrder: number;
};

function VerticalStepper({
  stages,
  currentStageId,
  isCancelled,
}: {
  stages: StageLite[];
  currentStageId: Id<"orderStages"> | null;
  isCancelled: boolean;
}) {
  // Etapas del flujo (excluye cancelación), ordenadas.
  const flow = stages
    .filter((s) => s.systemBucket !== "cancelled")
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeIndex = flow.findIndex((s) => s._id === currentStageId);

  if (isCancelled) {
    return (
      <div className="flex items-center gap-3 py-4 px-3 rounded-[10px] bg-muted/50">
        <div
          className="flex items-center justify-center size-10 rounded-full"
          style={{ backgroundColor: "var(--status-cancelled-light)", color: "var(--status-cancelled)" }}
        >
          <AlertTriangle className="size-5" />
        </div>
        <div>
          <p className="font-semibold text-sm" style={{ color: "var(--status-cancelled)" }}>
            Pedido cancelado
          </p>
          <p className="text-xs text-muted-foreground">Este pedido fue cancelado</p>
        </div>
      </div>
    );
  }

  return (
    <div className="py-1" role="list" aria-label="Progreso del pedido">
      <div className="space-y-0">
        {flow.map((step, index) => {
          const isCompleted = activeIndex >= 0 && index < activeIndex;
          const isCurrent = index === activeIndex;
          const isFuture = activeIndex < 0 || index > activeIndex;
          const bucket = step.systemBucket as Bucket;
          const Icon = BUCKET_ICON[bucket] ?? ClipboardList;
          const colorVar = BUCKET_COLOR[bucket] ?? "var(--status-new)";

          return (
            <div
              key={step._id}
              role="listitem"
              aria-current={isCurrent ? "step" : undefined}
              className="flex items-start gap-3 relative"
            >
              {/* Connector line */}
              {index > 0 && (
                <div
                  className="absolute left-[15px] top-0 -translate-y-full w-px h-3"
                  style={{
                    backgroundColor: isCompleted || isCurrent
                      ? colorVar
                      : "var(--border)",
                  }}
                />
              )}

              {/* Circle */}
              <div
                className={cn(
                  "relative z-10 flex items-center justify-center size-[30px] rounded-full shrink-0 text-sm transition-colors duration-150",
                  isCompleted && "border-0",
                  isCurrent && "ring-[3px] ring-offset-2 ring-offset-card",
                  isFuture && "border-2 border-border text-muted-foreground",
                )}
                style={
                  isCompleted
                    ? { backgroundColor: colorVar, color: "white" }
                    : isCurrent
                      ? { backgroundColor: "var(--card)", borderColor: colorVar, color: colorVar, "--tw-ring-color": colorVar } as React.CSSProperties
                      : undefined
                }
              >
                <Icon className="size-4" />
              </div>

              {/* Label */}
              <div className="pt-1 pb-4">
                <span
                  className={cn(
                    "text-sm leading-tight",
                    (isCompleted || isCurrent) ? "font-medium" : "text-muted-foreground",
                  )}
                  style={
                    isCompleted || isCurrent ? { color: colorVar } : undefined
                  }
                >
                  {step.name}
                </span>
                {isCurrent && (
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Paso actual
                  </span>
                )}
                {isCompleted && (
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Completado
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Cancel Confirmation (inline) ───────────────────────────

function CancelConfirmation({ onConfirm }: { onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="flex flex-col items-center gap-2 py-2">
        <p className="text-sm text-destructive font-medium">
          ¿Cancelar pedido?
        </p>
        <p className="text-xs text-muted-foreground text-center">
          El cliente va a recibir una notificación.
        </p>
        <div className="flex gap-2 mt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirming(false)}
          >
            No, volver
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              onConfirm();
              setConfirming(false);
            }}
          >
            Sí, cancelar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="text-sm text-muted-foreground hover:text-destructive transition-colors duration-150 flex items-center gap-1.5 mx-auto py-1 min-h-[44px]"
    >
      <AlertTriangle className="size-3.5" />
      Cancelar pedido
    </button>
  );
}
