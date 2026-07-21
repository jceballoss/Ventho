import { UtensilsCrossed, X } from "lucide-react";
import { Button } from "@/shared/ui/button";

interface TableContextBannerProps {
  tableName: string;
  activeOrderCount?: number;
  onDismiss?: () => void;
}

/**
 * Compact banner shown above menu categories when a table session is active.
 * Matches VendorHeader size — lightweight, non-intrusive.
 */
export function TableContextBanner({
  tableName,
  activeOrderCount,
  onDismiss,
}: TableContextBannerProps) {
  return (
    <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-accent-foreground/15 bg-accent px-3 py-2 text-xs font-semibold tracking-wide text-accent-foreground">
      <UtensilsCrossed className="size-4 shrink-0" />
      <span className="truncate">Mesa {tableName}</span>
      {activeOrderCount !== undefined && activeOrderCount > 0 && (
        <span className="font-medium text-accent-foreground/70">
          · {activeOrderCount}{" "}
          {activeOrderCount === 1 ? "pedido activo" : "pedidos activos"}
        </span>
      )}
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onDismiss}
          aria-label="Cerrar banner de mesa"
          className="-mr-1 size-6 shrink-0 text-accent-foreground/70 hover:text-accent-foreground"
        >
          <X className="size-3.5" />
        </Button>
      )}
    </div>
  );
}
