import { useParams, useNavigate, useSearchParams } from "react-router";
import { useQuery } from "@/lib/convex";
import { ArrowLeft, Plus, ChefHat } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import type { Doc, Id } from "../../convex/_generated/dataModel";

// Map order status to human-readable labels
const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  created: { label: "Creado", color: "bg-yellow-500" },
  paid: { label: "Pagado", color: "bg-blue-500" },
  in_preparation: { label: "En preparación", color: "bg-orange-500" },
  ready: { label: "Listo", color: "bg-green-500" },
  picked_up: { label: "Retirado", color: "bg-gray-500" },
  cancelled: { label: "Cancelado", color: "bg-red-500" },
};

function OrderStatusBadge({ status }: { status: string }) {
  const config = STATUS_LABELS[status] ?? {
    label: status,
    color: "bg-muted-foreground",
  };
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span className={`size-2 rounded-full ${config.color} shrink-0`} />
      {config.label}
    </span>
  );
}

function ItemsSummary({ items }: { items: Doc<"orders">["items"] }) {
  // Show first 3 product names as a comma-separated summary
  const names = items.slice(0, 3).map((item) => item.productName);
  const summary = names.join(", ");
  const extra = items.length > 3 ? ` +${items.length - 3} más` : "";
  return (
    <span className="text-xs text-muted-foreground truncate">
      {summary}
      {extra}
    </span>
  );
}

/**
 * Reconnection page for diners who lost their device or need to
 * re-scan a QR code for an already-active table.
 *
 * Lists orders at the table by pickupName (no payment info, no totals)
 * so the diner can find their order and resume tracking.
 */
export function TableOrderPickerPage() {
  const { slug, branchSlug } = useParams<{ slug: string; branchSlug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const tableIdParam = searchParams.get("table");
  const tableId = tableIdParam ? (tableIdParam as Id<"tables">) : null;

  // Get active session for this table
  const session = useQuery(
    api.tableSessions.getActiveForTable,
    tableId ? { tableId } : "skip",
  );

  // Get orders for this session (only when session exists)
  const orders = useQuery(
    api.orders.listByTableSession,
    session ? { tableSessionId: session._id } : "skip",
  );

  // Filter to show only non-terminal orders (created, paid, in_preparation, ready)
  const activeOrders = orders?.filter(
    (o) => !["picked_up", "cancelled"].includes(o.status),
  ) ?? [];

  // Loading: query is undefined
  if (session === undefined || orders === undefined) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  // No active session found
  if (session === null) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center px-4">
        <h2 className="text-xl font-bold mb-2">No hay pedidos activos</h2>
        <p className="text-muted-foreground mb-6">
          Esta mesa no tiene pedidos en curso.
        </p>
        <Button onClick={() => navigate(`/m/${slug}/${branchSlug ?? "principal"}?table=${tableIdParam}`)}>
          Hacer un nuevo pedido
        </Button>
      </div>
    );
  }

  function handleSelectOrder(orderId: Id<"orders">) {
    try {
      sessionStorage.setItem(
        "ventho_table_session",
        JSON.stringify({
          tableSessionId: session!._id,
          orderId,
        }),
      );
    } catch {
      // sessionStorage unavailable, proceed anyway
    }
    navigate(`/order/${orderId}`);
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Volver"
          className="min-h-[44px] min-w-[44px]"
        >
          <ArrowLeft className="size-5" />
        </Button>
        <h1 className="text-xl font-bold">Pedidos en la mesa</h1>
      </div>

      <div className="px-4 pb-[env(safe-area-inset-bottom)]">
        {activeOrders.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground mb-4">
              No hay pedidos activos en esta mesa.
            </p>
            <Button
              onClick={() =>
                navigate(`/m/${slug}/${branchSlug ?? "principal"}?table=${tableIdParam}`)
              }
            >
              Hacer un nuevo pedido
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Selecciona tu pedido para hacerle seguimiento:
            </p>

            {activeOrders.map((order) => (
              <button
                key={order._id}
                type="button"
                onClick={() => handleSelectOrder(order._id)}
                className="w-full text-left"
              >
                <Card className="hover:border-primary/50 transition-colors cursor-pointer active:scale-[0.99]">
                  <CardContent className="flex items-center gap-3 py-3 px-4">
                    <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <ChefHat className="size-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {order.pickupName || "Mesa"}
                      </p>
                      <ItemsSummary items={order.items} />
                      <div className="mt-1">
                        <OrderStatusBadge status={order.status} />
                      </div>
                    </div>
                    <span className="text-muted-foreground text-xs shrink-0">
                      #{order.orderNumber}
                    </span>
                  </CardContent>
                </Card>
              </button>
            ))}
          </div>
        )}

        {/* Nuevo pedido button — always visible */}
        <div className="mt-6">
          <Button
            variant="outline"
            className="w-full gap-2"
            onClick={() =>
              navigate(`/m/${slug}/${branchSlug ?? "principal"}?table=${tableIdParam}`)
            }
          >
            <Plus className="size-4" />
            Nuevo pedido
          </Button>
        </div>
      </div>
    </div>
  );
}
