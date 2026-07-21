import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useNavigate } from "react-router";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";

export function MyOrdersPage() {
  const navigate = useNavigate();
  const orders = useQuery(api.orders.listByCustomer);

  if (orders === undefined) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No tienes pedidos</h2>
        <p className="text-muted-foreground mb-4">Cuando hagas un pedido, aparecerá aquí.</p>
        <Button onClick={() => navigate("/")}>Ver menús</Button>
      </div>
    );
  }

  const statusLabels: Record<string, string> = {
    created: "Creado",
    paid: "Pagado",
    in_preparation: "En preparación",
    ready: "Listo para retirar",
    picked_up: "Retirado",
    cancelled: "Cancelado",
  };

  const statusColors: Record<string, string> = {
    created: "bg-blue-100 text-blue-800",
    paid: "bg-yellow-100 text-yellow-800",
    in_preparation: "bg-orange-100 text-orange-800",
    ready: "bg-green-100 text-green-800",
    picked_up: "bg-gray-100 text-gray-800",
    cancelled: "bg-red-100 text-red-800",
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Mis pedidos</h1>

      <div className="space-y-3">
        {orders.map((order) => (
          <Card
            key={order._id}
            className="p-4 cursor-pointer hover:bg-accent transition-colors"
            onClick={() => navigate(`/order/${order._id}`)}
          >
            <div className="flex justify-between items-start">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-semibold">#{order.orderNumber}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[order.status] ?? "bg-gray-100 text-gray-800"}`}>
                    {statusLabels[order.status] ?? order.status}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {order.items.length} {order.items.length === 1 ? "item" : "items"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(order._creationTime).toLocaleString("es-CL")}
                </p>
              </div>
              <span className="font-semibold">${order.totalAmount.toLocaleString("es-CL")}</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}