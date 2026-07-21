import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import {
  useState,
  useMemo,
  useEffect,
  type KeyboardEvent,
} from "react";
import { StatusBadge, type OrderStatus } from "@/shared/ui/status-badge";
import { MultiSelect } from "@/shared/ui/multi-select";
import { cn } from "@/lib/utils";
import type { Id } from "../../convex/_generated/dataModel";
import { PackageSearch } from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────

type SortOption =
  | "recent"
  | "oldest"
  | "orderNumberAsc"
  | "orderNumberDesc"
  | "itemsDesc"
  | "itemsAsc";

const SORT_LABELS: Record<SortOption, string> = {
  recent: "Más reciente",
  oldest: "Más antiguo",
  orderNumberAsc: "Nº pedido ↑",
  orderNumberDesc: "Nº pedido ↓",
  itemsDesc: "Más items",
  itemsAsc: "Menos items",
};

const SORT_OPTIONS: SortOption[] = [
  "recent",
  "oldest",
  "orderNumberDesc",
  "orderNumberAsc",
  "itemsDesc",
  "itemsAsc",
];

const ACTIVE_STATUSES: OrderStatus[] = [
  "created",
  "paid",
  "in_preparation",
  "ready",
];

const STATUS_LABELS: Record<OrderStatus, string> = {
  created: "Nuevo",
  paid: "Pagado",
  in_preparation: "Preparando",
  ready: "Listo",
  picked_up: "Retirado",
  cancelled: "Cancelado",
};

// ─── Helpers ─────────────────────────────────────────────────────

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

function formatElapsed(timestamp: number, now: number): string {
  const mins = Math.floor((now - timestamp) / 60000);
  if (mins < 1) return "Ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `hace ${hrs}h ${mins % 60}m`;
}

function sortOrders<
  T extends {
    _creationTime: number;
    orderNumber: number;
    items: unknown[];
  },
>(orders: T[], sort: SortOption): T[] {
  const sorted = [...orders];
  switch (sort) {
    case "recent":
      sorted.sort((a, b) => b._creationTime - a._creationTime);
      break;
    case "oldest":
      sorted.sort((a, b) => a._creationTime - b._creationTime);
      break;
    case "orderNumberAsc":
      sorted.sort((a, b) => a.orderNumber - b.orderNumber);
      break;
    case "orderNumberDesc":
      sorted.sort((a, b) => b.orderNumber - a.orderNumber);
      break;
    case "itemsDesc":
      sorted.sort((a, b) => b.items.length - a.items.length);
      break;
    case "itemsAsc":
      sorted.sort((a, b) => a.items.length - b.items.length);
      break;
  }
  return sorted;
}

// ─── Props ───────────────────────────────────────────────────────

interface OrderListViewProps {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
  onOrderClick: (orderId: Id<"orders">) => void;
}

// ─── Main Component ──────────────────────────────────────────────

export function OrderListView({
  vendorId,
  branchId,
  onOrderClick,
}: OrderListViewProps) {
  const [selectedStatuses, setSelectedStatuses] = useState<Set<OrderStatus>>(
    new Set(),
  );
  const [sort, setSort] = useState<SortOption>("recent");

  // Ticking clock so elapsed times stay fresh
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // Fetch orders per active status
  const createdOrders = useQuery(api.orders.listByVendorAndStatus, {
    vendorId,
    branchId,
    status: "created",
  });
  const paidOrders = useQuery(api.orders.listByVendorAndStatus, {
    vendorId,
    branchId,
    status: "paid",
  });
  const preparingOrders = useQuery(api.orders.listByVendorAndStatus, {
    vendorId,
    branchId,
    status: "in_preparation",
  });
  const readyOrders = useQuery(api.orders.listByVendorAndStatus, {
    vendorId,
    branchId,
    status: "ready",
  });

  const isLoading =
    createdOrders === undefined ||
    paidOrders === undefined ||
    preparingOrders === undefined ||
    readyOrders === undefined;

  // Merge, filter, and sort
  const sortedOrders = useMemo(() => {
    if (isLoading) return [];

    const all = [
      ...(createdOrders ?? []),
      ...(paidOrders ?? []),
      ...(preparingOrders ?? []),
      ...(readyOrders ?? []),
    ];

    const filtered =
      selectedStatuses.size === 0
        ? all
        : all.filter((o) => selectedStatuses.has(o.status as OrderStatus));

    return sortOrders(filtered, sort);
  }, [
    isLoading,
    createdOrders,
    paidOrders,
    preparingOrders,
    readyOrders,
    selectedStatuses,
    sort,
  ]);

  // ── Render ───────────────────────────────────────────────────

  function handleCardKeyDown(
    e: KeyboardEvent<HTMLDivElement>,
    orderId: Id<"orders">,
  ) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOrderClick(orderId);
    }
  }

  const statusOptions = ACTIVE_STATUSES.map((s) => ({
    value: s,
    label: STATUS_LABELS[s],
  }));

  return (
    <div className="flex flex-col gap-4">
      {/* Filters + Sort controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {/* Status filter */}
        <MultiSelect
          options={statusOptions}
          value={Array.from(selectedStatuses)}
          onChange={(values) =>
            setSelectedStatuses(new Set(values as OrderStatus[]))
          }
          placeholder="Filtrar por estado"
          label="Filtrar pedidos por estado"
        />

        {/* Sort control */}
        <div className="flex items-center gap-2">
          <label
            htmlFor="order-list-sort"
            className="sr-only text-sm text-muted-foreground"
          >
            Ordenar pedidos
          </label>
          <select
            id="order-list-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="h-9 min-h-[44px] rounded-lg border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {SORT_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Orders feed */}
      {isLoading ? (
        <div className="flex flex-col gap-2.5">
          <OrderCardSkeleton />
          <OrderCardSkeleton />
          <OrderCardSkeleton />
        </div>
      ) : sortedOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="rounded-full p-3 mb-4 bg-muted text-muted-foreground">
            <PackageSearch className="size-6" />
          </div>
          <p className="text-sm text-muted-foreground max-w-[30ch]">
            No hay pedidos que coincidan con los filtros.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {sortedOrders.map((order) => {
            const itemsCount = order.items.length;
            const previewItems = order.items.slice(0, 2);
            const remaining = Math.max(0, itemsCount - 2);

            return (
              <div
                key={order._id}
                className="group cursor-pointer focus-visible:outline-none"
                onClick={() => onOrderClick(order._id)}
                onKeyDown={(e) => handleCardKeyDown(e, order._id)}
                tabIndex={0}
                role="button"
                aria-label={`Pedido #${order.orderNumber} de ${order.pickupName}`}
              >
                <div
                  className={cn(
                    "flex flex-col gap-3 bg-card rounded-[10px] border border-border p-4",
                    "shadow-rest transition-shadow hover:shadow-lift",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  )}
                >
                  {/* Top row: Status badge + elapsed time */}
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={order.status as OrderStatus} />
                    <span className="text-xs font-semibold tabular-nums whitespace-nowrap text-muted-foreground">
                      {formatElapsed(order._creationTime, now)}
                    </span>
                  </div>

                  {/* Second row: Order number + pickup name */}
                  <div className="flex items-baseline gap-3">
                    <span className="text-[1.5rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
                      #{order.orderNumber}
                    </span>
                    <span className="text-sm font-semibold truncate text-muted-foreground">
                      {order.pickupName}
                    </span>
                  </div>

                  {/* Third row: Item summary (first 2 items + "+N más") */}
                  <div className="flex flex-col gap-0.5">
                    {previewItems.map((item, i) => (
                      <p
                        key={i}
                        className="text-xs leading-snug text-muted-foreground truncate"
                      >
                        {item.quantity}x {item.productName}
                        {item.options != null &&
                          item.options.length > 0 && (
                            <span className="text-[11px] ml-1">
                              (
                              {item.options
                                .map((o) => o.optionName)
                                .join(", ")}
                              )
                            </span>
                          )}
                      </p>
                    ))}
                    {remaining > 0 && (
                      <p className="text-xs font-medium text-muted-foreground mt-0.5">
                        +{remaining} más
                      </p>
                    )}
                  </div>

                  {/* Bottom row: Items count + total */}
                  <div className="flex items-center justify-between border-t border-border pt-2.5 mt-0.5">
                    <span className="text-xs font-medium tabular-nums text-muted-foreground">
                      {itemsCount}{" "}
                      {itemsCount === 1 ? "item" : "items"}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatPrice(order.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Skeleton ────────────────────────────────────────────────────

function OrderCardSkeleton() {
  return (
    <div className="rounded-[10px] border border-border bg-card p-4 animate-pulse">
      <div className="flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <div className="h-5 bg-muted rounded w-20" />
          <div className="h-4 bg-muted rounded w-12" />
        </div>
        <div className="flex items-baseline gap-3">
          <div className="h-8 bg-muted rounded w-16" />
          <div className="h-5 bg-muted rounded w-2/5" />
        </div>
        <div className="h-4 bg-muted rounded w-full" />
        <div className="h-4 bg-muted rounded w-3/5" />
        <div className="flex justify-between items-center pt-2.5 mt-0.5 border-t border-border">
          <div className="h-4 bg-muted rounded w-16" />
          <div className="h-5 bg-muted rounded w-20" />
        </div>
      </div>
    </div>
  );
}
