import { Check, Utensils } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { Doc } from "../../convex/_generated/dataModel";

export type ProductPromotion = {
  discountedPrice: number;
  discountType: "percentage" | "fixed";
  discountValue: number;
  name: string;
};

interface ProductCardProps {
  product: Doc<"products">;
  imageUrl?: string | null;
  promotion?: ProductPromotion | null;
  /** Units of this product currently in the cart (shows a badge when > 0). */
  quantity?: number;
  /** Destination of the whole-card tap — the item detail screen. */
  href: string;
  /** Warms the detail query before navigation (pointer-down / hover / focus). */
  onPrefetch?: () => void;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

export function ProductCard({
  product,
  imageUrl,
  promotion,
  quantity = 0,
  href,
  onPrefetch,
}: ProductCardProps) {
  const isUnavailable = !product.available;
  const isOutOfStock =
    product.stockEnabled &&
    product.currentStock !== undefined &&
    product.currentStock <= 0;
  const disabled = isUnavailable || isOutOfStock;

  const inCart = quantity > 0;

  const hasPromo =
    promotion != null && promotion.discountedPrice < product.price;
  const promoBadge =
    promotion != null
      ? promotion.discountType === "percentage"
        ? `-${promotion.discountValue}%`
        : `-${formatPrice(promotion.discountValue)}`
      : null;

  const initial = product.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <Link
      to={href}
      onPointerDown={onPrefetch}
      onMouseEnter={onPrefetch}
      onFocus={onPrefetch}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[14px] border border-border bg-card text-left shadow-rest transition-[box-shadow,transform] duration-150 hover:shadow-lift active:scale-[0.99]",
        disabled && "opacity-60",
      )}
    >
      {/* Media */}
      <div className="relative aspect-4/3 overflow-hidden bg-secondary">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center bg-linear-to-br from-secondary to-border">
            <div className="flex flex-col items-center gap-1 text-muted-foreground">
              <span className="text-[30px] font-bold leading-none text-foreground/55">
                {initial}
              </span>
              <Utensils className="size-5 opacity-70" strokeWidth={1.6} />
            </div>
          </div>
        )}

        {/* Top-left: stock state takes priority over promo */}
        {disabled ? (
          <span className="absolute left-2 top-2 inline-flex min-h-[22px] items-center rounded-full bg-card px-2 text-[11px] font-bold text-status-cancelled shadow-rest">
            {isOutOfStock ? "Sin stock" : "No disponible"}
          </span>
        ) : (
          promoBadge && (
            <span className="absolute left-2 top-2 inline-flex min-h-[22px] items-center rounded-full bg-accent px-2 text-[11px] font-bold uppercase tracking-wide text-primary shadow-rest">
              {promoBadge}
            </span>
          )
        )}

        {/* Top-right: subtle "in cart" feedback */}
        {inCart && (
          <span
            className="absolute right-2 top-2 inline-flex min-h-6 items-center gap-1 rounded-full bg-foreground py-0 pl-[7px] pr-[9px] text-xs font-bold tabular-nums text-background shadow-lift"
            aria-label={`${quantity} en el carrito`}
          >
            <Check className="size-[13px]" strokeWidth={2.6} />
            {quantity}
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-1 px-[11px] pb-3 pt-2.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
          {product.name}
        </h3>
        {product.description && (
          <p className="line-clamp-1 text-xs leading-snug text-muted-foreground">
            {product.description}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-baseline gap-1.5 pt-2 tabular-nums">
          {hasPromo && promotion ? (
            <>
              <span className="text-[15px] font-bold leading-tight text-primary">
                {formatPrice(promotion.discountedPrice)}
              </span>
              <span className="text-xs leading-none text-muted-foreground line-through">
                {formatPrice(product.price)}
              </span>
            </>
          ) : (
            <span className="text-[15px] font-bold leading-tight text-foreground">
              {formatPrice(product.price)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
