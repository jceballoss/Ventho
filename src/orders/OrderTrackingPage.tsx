import { useParams, Link } from "react-router";
import { useQuery, useMutation } from "@/lib/convex";
import {
  AlertTriangle,
  ClipboardList,
  CreditCard,
  ChefHat,
  CheckCircle2,
  Package,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { StatusStepper } from "./StatusStepper";
import { CustomerLoyaltyCard } from "@/loyalty/CustomerLoyaltyCard";
import type { Id } from "../../convex/_generated/dataModel";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

const CANCELABLE_STATUSES = new Set(["created", "paid", "in_preparation"]);

type StatusKey =
  | "created"
  | "paid"
  | "in_preparation"
  | "ready"
  | "picked_up"
  | "cancelled";

interface StatusConfig {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  /** CSS var for the saturated color (icon + title). */
  colorVar: string;
  /** CSS var for the light tint badge background. */
  tintVar: string;
}

const STATUS_CONFIG: Record<StatusKey, StatusConfig> = {
  created: {
    icon: ClipboardList,
    title: "Pedido recibido",
    subtitle: "Recibimos tu pedido",
    colorVar: "--status-new",
    tintVar: "--status-new-light",
  },
  paid: {
    icon: CreditCard,
    title: "Pago confirmado",
    subtitle: "Tu pago fue confirmado",
    colorVar: "--status-paid",
    tintVar: "--status-paid-light",
  },
  in_preparation: {
    icon: ChefHat,
    title: "En preparación",
    subtitle: "Estamos preparando tu pedido",
    colorVar: "--status-preparing",
    tintVar: "--status-preparing-light",
  },
  ready: {
    icon: CheckCircle2,
    title: "¡Listo para retirar!",
    subtitle: "Pasa a retirar tu pedido",
    colorVar: "--status-ready",
    tintVar: "--status-ready-light",
  },
  picked_up: {
    icon: Package,
    title: "Pedido retirado",
    subtitle: "¡Gracias por tu compra!",
    colorVar: "--foreground",
    tintVar: "--secondary",
  },
  cancelled: {
    icon: XCircle,
    title: "Pedido cancelado",
    subtitle: "Este pedido fue cancelado",
    colorVar: "--status-cancelled",
    tintVar: "--status-cancelled-light",
  },
};

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Efectivo",
  mercadopago: "Mercado Pago",
};

export function OrderTrackingPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const order = useQuery(
    api.orders.get,
    orderId ? { orderId: orderId as Id<"orders"> } : "skip",
  );
  const cancelOrder = useMutation(api.orders.cancel);

  if (order === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  if (order === null) {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Pedido no encontrado
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Este pedido no existe o no tienes acceso.
          </p>
          <Link
            to="/my-orders"
            className="mt-5 inline-block text-sm font-semibold text-primary hover:underline"
          >
            Ver mis pedidos
          </Link>
        </div>
      </div>
    );
  }

  async function handleCancel() {
    try {
      await cancelOrder({ orderId: order!._id });
      toast.success("Pedido cancelado");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Error al cancelar el pedido";
      toast.error(message);
    }
  }

  const status = order.status as StatusKey;
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.created;
  const HeroIcon = config.icon;
  const isCancelled = status === "cancelled";
  const canCancel = CANCELABLE_STATUSES.has(status);
  const paymentLabel = order.paymentMethod
    ? PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod
    : null;

  return (
    <div className="flex min-h-screen flex-col px-3 pt-3.5 pb-10">
      {/* Header row */}
      <header className="mb-3 flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">
          Pedido #{order.orderNumber}
        </span>
        <Link
          to="/my-orders"
          className="flex min-h-9 items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Mis pedidos
        </Link>
      </header>

      <div className="flex flex-col gap-3">
        {/* Status hero */}
        <section className="rounded-xl border border-border bg-card p-5 shadow-rest">
          <div className="flex flex-col items-center text-center">
            <div
              className="grid size-20 place-items-center rounded-full"
              style={{
                backgroundColor: `var(${config.tintVar})`,
                color: `var(${config.colorVar})`,
              }}
            >
              <HeroIcon className="size-9" />
            </div>
            <h1
              className="mt-3 text-[1.75rem] font-bold leading-tight"
              style={{ color: `var(${config.colorVar})` }}
            >
              {config.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {config.subtitle}
            </p>
          </div>

          {!isCancelled && (
            <>
              <div className="mt-4">
                <StatusStepper currentStatus={order.status} />
              </div>

              {/* Pickup highlight */}
              <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-secondary px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">A nombre de</p>
                  <p className="truncate text-base font-semibold text-foreground">
                    {order.pickupName}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                  Pedido #{order.orderNumber}
                </span>
              </div>
            </>
          )}
        </section>

        {/* Loyalty balance (client) */}
        <CustomerLoyaltyCard
          vendorId={order.vendorId}
          phone={order.customerPhone ?? undefined}
        />

        {/* Order detail */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-rest">
          <h2 className="mb-3 text-base font-semibold text-foreground">
            Detalle del pedido
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Nombre</dt>
              <dd className="font-medium text-foreground">{order.pickupName}</dd>
            </div>
            {order.customerPhone && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Teléfono</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {order.customerPhone}
                </dd>
              </div>
            )}
            {paymentLabel && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Método de pago</dt>
                <dd className="font-medium text-foreground">{paymentLabel}</dd>
              </div>
            )}
            {order.note && (
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-muted-foreground">Nota</dt>
                <dd className="max-w-[65%] text-right font-medium text-foreground">
                  {order.note}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* Items */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-rest">
          <h2 className="mb-3 text-base font-semibold text-foreground">
            Productos
          </h2>
          <div className="space-y-2">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">
                    {item.quantity}x {item.productName}
                  </p>
                  {item.options && item.options.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {item.options.map((o) => o.optionName).join(", ")}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-xs italic text-muted-foreground">
                      {item.notes}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-sm font-medium tabular-nums text-foreground">
                  {formatPrice(item.subtotal)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <span className="text-sm font-semibold text-foreground">Total</span>
            <span className="text-lg font-bold tabular-nums text-foreground">
              {formatPrice(order.totalAmount)}
            </span>
          </div>
        </section>

        {/* Cancel */}
        {canCancel && (
          <button
            type="button"
            onClick={handleCancel}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-status-cancelled/40 text-sm font-semibold text-status-cancelled transition-colors hover:bg-status-cancelled-light active:scale-[0.99]"
          >
            <AlertTriangle className="size-4" />
            Cancelar pedido
          </button>
        )}
      </div>
    </div>
  );
}
