import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface QuantityStepperProps {
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  /** Disable the + button (e.g. when stock cap is reached). */
  disableIncrement?: boolean;
  /** Item name, used to build accessible labels. */
  label?: string;
  className?: string;
}

/**
 * Inline quantity control: [ − n + ] as a rounded-full pill.
 * At quantity 1 the minus becomes a red trash icon (removes the item).
 * Neutral by design — Fuego is reserved for the primary cart/checkout CTA.
 * Shared by the customer menu (ProductCard) and the cart (CartItem).
 */
export function QuantityStepper({
  quantity,
  onIncrement,
  onDecrement,
  disableIncrement = false,
  label,
  className,
}: QuantityStepperProps) {
  const removes = quantity === 1;
  const suffix = label ? ` de ${label}` : "";

  return (
    <div
      className={cn(
        "flex h-11 items-center gap-1 rounded-full border border-border bg-card p-1 shadow-rest",
        className,
      )}
    >
      <button
        type="button"
        onClick={onDecrement}
        aria-label={
          removes
            ? label
              ? `Quitar ${label} del carrito`
              : "Quitar del carrito"
            : `Quitar uno${suffix}`
        }
        className="grid size-9 place-items-center rounded-full text-foreground transition-colors hover:bg-secondary active:scale-95"
      >
        {removes ? (
          <Trash2 className="size-4 text-status-cancelled" />
        ) : (
          <Minus className="size-4" />
        )}
      </button>
      <span
        aria-live="polite"
        className="min-w-6 text-center text-sm font-semibold tabular-nums text-foreground"
      >
        {quantity}
      </span>
      <button
        type="button"
        disabled={disableIncrement}
        onClick={onIncrement}
        aria-label={`Sumar uno${suffix}`}
        className="grid size-9 place-items-center rounded-full text-foreground transition-colors hover:bg-secondary active:scale-95 disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
