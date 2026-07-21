import { useParams, useNavigate, useSearchParams } from "react-router";
import { useQuery } from "@/lib/convex";
import { ArrowLeft, Minus, Plus, Share2, Utensils } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useCart, type CartLineOption } from "@/shared/hooks/useCart";
import { cn } from "@/lib/utils";
import {
  ProductOptionsPicker,
  buildDefaultSelection,
  isOptionSelectionValid,
  type OptionSelection,
} from "@/menu/ProductOptionsPicker";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

export function ItemDetailPage() {
  const { slug, branchSlug, productId } = useParams<{ slug: string; branchSlug: string; productId: string }>();
  const [searchParams] = useSearchParams();
  const tableIdParam = searchParams.get("table");
  const tableSuffix = tableIdParam ? `?table=${tableIdParam}` : "";
  const navigate = useNavigate();

  const data = useQuery(
    api.menu.getProduct,
    productId ? { productId: productId as Id<"products"> } : "skip",
  );

  const { items, vendorId, addLine } = useCart();
  const [qty, setQty] = useState(1);
  const [selection, setSelection] = useState<OptionSelection>({});

  const optionGroups = data && data !== null ? data.optionGroups : [];

  // Pre-select the first available option for single required groups.
  useEffect(() => {
    if (!data || data === null) return;
    setSelection((prev) => buildDefaultSelection(data.optionGroups, prev));
  }, [data]);

  function goBack() {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(`/m/${slug}/${branchSlug}${tableSuffix}`);
    }
  }

  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Enlace copiado");
      }
    } catch {
      // cancelled — ignore
    }
  }

  // Selected options resolved to CartLineOption[] (in group + option order).
  const selectedOptions = useMemo<CartLineOption[]>(() => {
    if (!data || data === null) return [];
    const result: CartLineOption[] = [];
    for (const group of data.optionGroups) {
      const chosen = selection[group._id] ?? [];
      for (const option of group.options) {
        if (chosen.includes(option._id)) {
          result.push({
            optionId: option._id,
            groupName: group.name,
            optionName: option.name,
            priceDelta: option.priceDelta,
          });
        }
      }
    }
    return result;
  }, [data, selection]);

  const isSelectionValid = useMemo(
    () =>
      data && data !== null
        ? isOptionSelectionValid(data.optionGroups, selection)
        : true,
    [data, selection],
  );

  if (data === undefined) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold">Producto no encontrado</h1>
        <button
          type="button"
          onClick={goBack}
          className="mt-4 text-sm font-medium text-primary hover:underline"
        >
          Volver a la carta
        </button>
      </div>
    );
  }

  const { product, vendor, sessionActive } = data;

  const isUnavailable = !product.available;
  const isOutOfStock =
    product.stockEnabled &&
    product.currentStock !== undefined &&
    product.currentStock <= 0;
  const disabled = isUnavailable || isOutOfStock || !sessionActive;

  const hasPromo =
    product.promotion != null && product.promotion.discountedPrice < product.price;
  const basePrice = hasPromo ? product.promotion!.discountedPrice : product.price;
  const optionsDelta = selectedOptions.reduce((sum, o) => sum + o.priceDelta, 0);
  const unitPrice = basePrice + optionsDelta;

  // Units of this product (across all option variants) already in the cart.
  const existing =
    vendorId === vendor._id
      ? items
        .filter((i) => i.productId === product._id)
        .reduce((sum, i) => sum + i.quantity, 0)
      : 0;

  const remaining =
    product.stockEnabled && product.currentStock !== undefined
      ? Math.max(0, product.currentStock - existing)
      : Infinity;
  const atCap = qty >= remaining;

  const initial = product.name.trim().charAt(0).toUpperCase() || "?";

  function handleAdd() {
    if (disabled) return;
    if (!isSelectionValid) {
      toast.error("Selecciona las opciones requeridas");
      return;
    }
    if (remaining <= 0) {
      toast.error("No queda stock disponible");
      return;
    }
    const toAdd = Math.min(qty, remaining);
    addLine(
      vendor._id,
      vendor.slug,
      {
        productId: product._id,
        productName: product.name,
        unitPrice,
        imageUrl: product.imageUrl ?? undefined,
        options: selectedOptions.length > 0 ? selectedOptions : undefined,
      },
      toAdd,
      (product as any).branchId,
      branchSlug,
    );
    toast.success(
      toAdd === 1 ? "Agregado al carrito" : `${toAdd} agregados al carrito`,
    );
    goBack();
  }

  return (
    <div className="pb-24">
      {/* Top bar */}
      <div className="sticky top-0 z-10 flex items-center justify-between bg-background px-3 pb-2 pt-3">
        <button
          type="button"
          onClick={goBack}
          aria-label="Volver"
          className="grid size-10 place-items-center rounded-full text-foreground transition-[background,transform] duration-150 hover:bg-secondary active:scale-90"
        >
          <ArrowLeft className="size-6" strokeWidth={2.1} />
        </button>
        <button
          type="button"
          onClick={handleShare}
          aria-label="Compartir"
          className="grid size-10 place-items-center rounded-full text-foreground transition-[background,transform] duration-150 hover:bg-secondary active:scale-90"
        >
          <Share2 className="size-6" />
        </button>
      </div>

      <div className="px-4 pt-1">
        {/* Media + price pill */}
        <div className="relative aspect-square overflow-hidden rounded-[14px] bg-secondary">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt=""
              className={cn(
                "size-full object-cover",
                disabled && "opacity-55",
              )}
            />
          ) : (
            <div
              className={cn(
                "grid size-full place-items-center bg-linear-to-br from-secondary to-border",
                disabled && "opacity-55",
              )}
            >
              <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                <span className="text-[52px] font-bold leading-none text-foreground/50">
                  {initial}
                </span>
                <Utensils className="size-[30px] opacity-70" strokeWidth={1.5} />
              </div>
            </div>
          )}

          {disabled ? (
            <span className="absolute left-3 top-3 inline-flex min-h-[26px] items-center rounded-full bg-card px-3 text-xs font-bold text-status-cancelled shadow-rest">
              {isOutOfStock
                ? "Sin stock"
                : !product.available
                  ? "No disponible"
                  : "Cerrado"}
            </span>
          ) : (
            <span className="absolute bottom-3 left-3 inline-flex min-h-[34px] items-baseline gap-2 rounded-full bg-foreground px-3.5 py-1.5 text-[17px] font-bold tabular-nums text-background shadow-float">
              {formatPrice(basePrice)}
              {hasPromo && (
                <span className="text-[13px] font-medium text-background/70 line-through">
                  {formatPrice(product.price)}
                </span>
              )}
            </span>
          )}
        </div>

        {/* Head */}
        <h1 className="mt-4 text-2xl font-semibold leading-tight tracking-tight text-foreground">
          {product.name}
        </h1>
        {product.description && (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {product.description}
          </p>
        )}

        {optionGroups.length > 0 && (
          <ProductOptionsPicker
            className="mt-6"
            optionGroups={optionGroups}
            selection={selection}
            onSelectionChange={setSelection}
          />
        )}
      </div>

      {/* Action dock */}
      <div
        className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] px-3 pt-2"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
      >
        {disabled ? (
          <div className="flex min-h-[56px] items-center justify-center rounded-[14px] border border-border bg-secondary text-[15px] font-bold text-muted-foreground">
            {isOutOfStock
              ? "Sin stock"
              : !product.available
                ? "No disponible"
                : "No recibiendo pedidos"}
          </div>
        ) : (
          <div className="flex min-h-[56px] items-center gap-2.5 rounded-[14px] bg-primary py-2 pl-[18px] pr-2 shadow-float">
            <button
              type="button"
              onClick={handleAdd}
              disabled={!isSelectionValid}
              className="flex min-w-0 flex-1 items-center justify-between gap-2.5 text-[15px] font-bold text-primary-foreground disabled:opacity-70"
            >
              <span>
                {isSelectionValid
                  ? "Agregar al carrito"
                  : "Selecciona las opciones"}
              </span>
              <span className="tabular-nums">{formatPrice(unitPrice * qty)}</span>
            </button>
            <div className="inline-flex h-11 shrink-0 items-center gap-0.5 rounded-full bg-[#9A1E12] p-1">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Quitar uno"
                className="grid size-9 place-items-center rounded-full text-primary-foreground transition-[background,transform] duration-150 hover:bg-white/15 active:scale-90"
              >
                <Minus className="size-4" strokeWidth={2.6} />
              </button>
              <span className="min-w-[22px] text-center text-[15px] font-bold tabular-nums text-primary-foreground">
                {qty}
              </span>
              <button
                type="button"
                disabled={atCap}
                onClick={() => setQty((q) => q + 1)}
                aria-label="Sumar uno"
                className="grid size-9 place-items-center rounded-full text-primary-foreground transition-[background,transform] duration-150 hover:bg-white/15 active:scale-90 disabled:opacity-40"
              >
                <Plus className="size-4" strokeWidth={2.6} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
