import { ImageOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { QuantityStepper } from "@/shared/ui/quantity-stepper";
import type { CartLineOption } from "@/shared/hooks/useCart";

interface CartItemData {
  lineId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
  imageUrl?: string;
  options?: CartLineOption[];
}

interface CartItemProps {
  item: CartItemData;
  onUpdateQuantity: (lineId: string, quantity: number) => void;
  onRemove: (lineId: string) => void;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

export function CartItem({ item, onUpdateQuantity, onRemove }: CartItemProps) {
  const subtotal = item.unitPrice * item.quantity;
  const [removing, setRemoving] = useState(false);

  function handleDecrement() {
    if (item.quantity === 1) {
      // Wait for the exit animation, then remove from cart.
      setRemoving(true);
      setTimeout(() => onRemove(item.lineId), 200);
    } else {
      onUpdateQuantity(item.lineId, item.quantity - 1);
    }
  }

  const optionsLabel = item.options?.map((o) => o.optionName).join(", ");

  return (
    <article
      className={cn(
        "grid grid-cols-[64px_1fr_auto] items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-rest",
        removing && "animate-fade-slide-exit",
      )}
    >
      {/* Product image */}
      <div className="grid size-16 place-items-center overflow-hidden rounded-xl bg-secondary text-muted-foreground">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.productName}
            className="size-full object-cover"
          />
        ) : (
          <ImageOff className="size-5" />
        )}
      </div>

      {/* Info */}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-snug text-foreground">
          {item.productName}
        </p>
        {optionsLabel && (
          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">
            {optionsLabel}
          </p>
        )}
        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
          {formatPrice(item.unitPrice)} c/u
        </p>
        {item.notes && (
          <p className="mt-0.5 line-clamp-2 text-xs italic text-muted-foreground">
            {item.notes}
          </p>
        )}
        <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
          {formatPrice(subtotal)}
        </p>
      </div>

      <QuantityStepper
        quantity={item.quantity}
        label={item.productName}
        onIncrement={() => onUpdateQuantity(item.lineId, item.quantity + 1)}
        onDecrement={handleDecrement}
      />
    </article>
  );
}
