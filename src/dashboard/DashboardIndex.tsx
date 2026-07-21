import { Navigate } from "react-router";
import { useActiveVendor } from "@/shared/hooks/useActiveVendor";

/**
 * Default dashboard landing. Routes each vendor type to its primary screen:
 * productoras → Eventos, gastronomic vendors → Pedidos.
 */
export function DashboardIndex() {
  const { vendor, isLoading } = useActiveVendor();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (vendor?.vendorType === "productora") {
    return <Navigate to="/dashboard/events" replace />;
  }

  return <Navigate to="/dashboard/orders" replace />;
}
