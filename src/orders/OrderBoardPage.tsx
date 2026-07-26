import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useState, useCallback, useEffect } from "react";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import {
  ClipboardList,
  Clock,
  ChefHat,
  CheckCircle2,
  Package,
  CreditCard,
  LayoutGrid,
  List,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/ui/tabs";
import { OrderDetailPanel } from "@/orders/OrderDetailPanel";
import { ManualOrderDialog } from "@/orders/ManualOrderDialog";
import { OrderListView } from "@/orders/OrderListView";
import { cn } from "@/lib/utils";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "../../convex/_generated/dataModel";

type BoardColumn = FunctionReturnType<typeof api.orders.getBoard>["columns"][number];

type Bucket =
  | "created"
  | "paid"
  | "in_preparation"
  | "ready"
  | "picked_up"
  | "cancelled";

const BUCKET_ICON: Record<Bucket, React.ComponentType<{ className?: string }>> = {
  created: ClipboardList,
  paid: CreditCard,
  in_preparation: ChefHat,
  ready: CheckCircle2,
  picked_up: Package,
  cancelled: Clock,
};

const BUCKET_COLOR: Record<Bucket, string> = {
  created: "var(--status-new)",
  paid: "var(--status-paid)",
  in_preparation: "var(--status-preparing)",
  ready: "var(--status-ready)",
  picked_up: "var(--status-new)",
  cancelled: "var(--status-cancelled)",
};

const BUCKET_LIGHT: Record<Bucket, string> = {
  created: "var(--status-new-light)",
  paid: "var(--status-paid-light)",
  in_preparation: "var(--status-preparing-light)",
  ready: "var(--status-ready-light)",
  picked_up: "var(--status-new-light)",
  cancelled: "var(--status-cancelled-light)",
};

function elapsedMinutes(timestamp: number, now: number): number {
  return Math.floor((now - timestamp) / 60000);
}

function formatElapsed(timestamp: number, now: number): string {
  const mins = elapsedMinutes(timestamp, now);
  if (mins < 1) return "Ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `hace ${hrs}h ${mins % 60}m`;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

type OrderOption = { groupName: string; optionName: string; priceDelta: number };

type OrderItem = {
  quantity: number;
  productName: string;
  options?: OrderOption[];
};

function OrderItemSummary({ items }: { items: OrderItem[] }) {
  return (
    <div className="flex flex-col gap-0.5 text-xs leading-snug text-muted-foreground min-h-[34px]">
      {items.map((item, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          <p className="text-xs leading-snug text-muted-foreground">
            {item.quantity}× {item.productName}
          </p>
          {item.options && item.options.length > 0 && (
            <ul
              className="ml-[14px] flex flex-col gap-0.5 list-none p-0"
              aria-label={`Opciones de ${item.productName}`}
            >
              {item.options.map((opt, j) => (
                <li
                  key={j}
                  className="text-[11px] leading-snug text-muted-foreground"
                >
                  <span className="mr-1" aria-hidden>
                    -
                  </span>
                  <span className="italic">{opt.optionName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function OrderBoardPage() {
  const { vendor, branch, isLoading } = useActiveBranch();

  const [selectedOrderId, setSelectedOrderId] = useState<Id<"orders"> | null>(null);
  const [manualOrderOpen, setManualOrderOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string | null>(null);

  // View mode: persisted in localStorage so it survives reloads.
  const [viewMode, setViewMode] = useState<"kanban" | "list">(() => {
    try {
      return (
        (localStorage.getItem("ventho-order-view") as "kanban" | "list") ??
        "kanban"
      );
    } catch {
      return "kanban";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("ventho-order-view", viewMode);
    } catch {
      // Ignore quota / private mode
    }
  }, [viewMode]);

  // Ticking clock so elapsed times stay fresh without a reload.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const permissions = useQuery(
    api.staff.myPermissions,
    vendor ? { vendorId: vendor._id } : "skip",
  );
  // Los garzones ven únicamente los pedidos de sus mesas asignadas.
  const onlyMyTables = permissions?.role === "garzon";

  const board = useQuery(
    api.orders.getBoard,
    vendor
      ? { vendorId: vendor._id, branchId: branch?._id, onlyMyTables }
      : "skip",
  );

  const columns = board?.columns ?? [];

  // Default the mobile tab to the first stage once loaded.
  useEffect(() => {
    if (activeTab === null && columns.length > 0) {
      setActiveTab(columns[0].stage._id);
    }
  }, [activeTab, columns]);

  const handleOrderClick = useCallback((orderId: Id<"orders">) => {
    setSelectedOrderId(orderId);
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedOrderId(null);
  }, []);

  useEffect(() => {
    if (!selectedOrderId) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClosePanel();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedOrderId, handleClosePanel]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">
          No tienes un negocio registrado
        </h2>
        <p className="text-muted-foreground mb-4">
          Crea tu negocio en Ajustes para empezar a recibir pedidos.
        </p>
        <Button onClick={() => (window.location.href = "/dashboard/settings")}>
          Ir a Ajustes
        </Button>
      </div>
    );
  }

  return (
    <>
      {/* Header */}
      <div
        id="tour-orders-board"
        className="flex items-start justify-between gap-4 mb-6 lg:mb-8"
      >
        <div>
          <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.01em]">
            Tablero de pedidos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Seguimiento en vivo · etapas configurables en Ajustes
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="flex items-center rounded-lg bg-muted p-0.5"
            role="group"
            aria-label="Vista del tablero"
          >
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              aria-pressed={viewMode === "kanban"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all min-h-[44px]",
                viewMode === "kanban"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutGrid className="size-4" />
              <span className="hidden sm:inline">Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all min-h-[44px]",
                viewMode === "list"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <List className="size-4" />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>
          <Button
            onClick={() => setManualOrderOpen(true)}
            size="touch"
            className="shrink-0 font-semibold hover:bg-[#9A1E12]"
          >
            <span className="hidden sm:inline">Nuevo pedido manual</span>
            <span className="sm:hidden">Nuevo</span>
          </Button>
        </div>
      </div>

      {viewMode === "kanban" ? (
        board === undefined ? (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border bg-secondary p-2.5 space-y-2.5 min-h-[300px]">
                <OrderCardSkeleton />
                <OrderCardSkeleton />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Mobile: Tabs */}
            <div className="lg:hidden">
              <Tabs
                value={activeTab ?? columns[0]?.stage._id}
                onValueChange={(v) => setActiveTab(v)}
              >
                <TabsList className="w-full overflow-x-auto">
                  {columns.map((col) => {
                    const bucket = col.stage.systemBucket as Bucket;
                    const Icon = BUCKET_ICON[bucket] ?? ClipboardList;
                    return (
                      <TabsTrigger
                        key={col.stage._id}
                        value={col.stage._id}
                        className="flex items-center gap-1.5 justify-center flex-1 whitespace-nowrap"
                      >
                        <Icon className="size-4 shrink-0" />
                        <span>{col.stage.name}</span>
                        <span
                          className="text-[0.625rem] leading-none font-semibold px-1.5 py-0.5 rounded-full min-w-5 text-center"
                          style={{
                            backgroundColor: BUCKET_LIGHT[bucket],
                            color: BUCKET_COLOR[bucket],
                          }}
                        >
                          {col.orders.length}
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                {columns.map((col) => (
                  <TabsContent key={col.stage._id} value={col.stage._id} className="mt-3">
                    <OrderColumn column={col} now={now} onOrderClick={handleOrderClick} />
                  </TabsContent>
                ))}
              </Tabs>
            </div>

            {/* Desktop: dynamic columns (horizontal scroll if many stages) */}
            <div className="hidden lg:flex lg:gap-4 lg:overflow-x-auto lg:pb-2">
              {columns.map((col) => (
                <div key={col.stage._id} className="min-w-[260px] flex-1">
                  <OrderColumn column={col} now={now} onOrderClick={handleOrderClick} />
                </div>
              ))}
            </div>
          </>
        )
      ) : (
        <OrderListView
          vendorId={vendor._id}
          branchId={branch?._id}
          onOrderClick={handleOrderClick}
        />
      )}

      <ManualOrderDialog
        vendorId={vendor._id}
        branchId={branch?._id}
        mpConnected={vendor.config?.mercadoPago?.connected ?? false}
        open={manualOrderOpen}
        onClose={() => setManualOrderOpen(false)}
        onCreated={(orderId) => setSelectedOrderId(orderId)}
      />

      <OrderDetailPanel
        orderId={selectedOrderId}
        open={selectedOrderId !== null}
        onClose={handleClosePanel}
      />
    </>
  );
}

function OrderColumn({
  column,
  now,
  onOrderClick,
}: {
  column: BoardColumn;
  now: number;
  onOrderClick: (orderId: Id<"orders">) => void;
}) {
  const bucket = column.stage.systemBucket as Bucket;
  const Icon = BUCKET_ICON[bucket] ?? ClipboardList;
  const colorVar = BUCKET_COLOR[bucket] ?? "var(--status-new)";
  const lightColorVar = BUCKET_LIGHT[bucket] ?? "var(--status-new-light)";
  const orders = column.orders;
  const target = column.stage.targetMinutes;

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-secondary min-h-[300px] lg:min-h-[610px]">
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border bg-card/60">
        <div
          className="flex items-center gap-2 text-sm font-semibold"
          style={{ color: colorVar }}
        >
          <Icon className="size-4 shrink-0" />
          <span className="truncate">{column.stage.name}</span>
        </div>
        <span className="inline-flex items-center justify-center min-w-7 h-6 px-2 rounded-full border border-border bg-card text-xs font-semibold text-foreground tabular-nums">
          {orders.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-2.5">
        {orders.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
            <div
              className="rounded-full p-2.5 mb-3"
              style={{ backgroundColor: lightColorVar, color: colorVar }}
            >
              <Icon className="size-5" />
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-[24ch]">
              Sin pedidos en esta etapa
            </p>
          </div>
        ) : (
          orders.map((order) => {
            const itemsCount = order.items.length;
            const mins = elapsedMinutes(order._creationTime, now);
            const overdue = target !== undefined && mins > target;

            return (
              <div
                key={order._id}
                className="group cursor-pointer focus-visible:outline-none"
                onClick={() => onOrderClick(order._id)}
                tabIndex={0}
                role="button"
                aria-label={`Pedido #${order.orderNumber} de ${order.pickupName}`}
                data-order-id={order._id}
              >
                <Card
                  size="sm"
                  interactive
                  className="rounded-[10px] gap-0! focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <CardContent className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[1.9rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
                        #{order.orderNumber}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-semibold tabular-nums whitespace-nowrap",
                          overdue ? "text-[var(--status-cancelled)]" : "text-muted-foreground",
                        )}
                      >
                        {formatElapsed(order._creationTime, now)}
                        {overdue ? " ⚠" : ""}
                      </span>
                    </div>

                    <p className="text-sm font-semibold truncate" title={order.pickupName}>
                      {order.pickupName}
                    </p>

                    <OrderItemSummary items={order.items} />

                    <div className="border-t border-border/60 pt-2 mt-0.5 text-xs font-medium tabular-nums">
                      {itemsCount} {itemsCount === 1 ? "item" : "items"} · {formatPrice(order.totalAmount)}
                    </div>
                  </CardContent>
                </Card>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function OrderCardSkeleton() {
  return (
    <Card size="sm" className="rounded-[10px]">
      <CardContent>
        <div className="animate-pulse flex flex-col gap-2">
          <div className="flex justify-between items-center">
            <div className="h-7 bg-muted rounded w-16" />
            <div className="h-3 bg-muted rounded w-12" />
          </div>
          <div className="h-4 bg-muted rounded w-2/3" />
          <div className="h-3 bg-muted rounded w-full" />
          <div className="h-3 bg-muted rounded w-1/2 mt-1" />
        </div>
      </CardContent>
    </Card>
  );
}
