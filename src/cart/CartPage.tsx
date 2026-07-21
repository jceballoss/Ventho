import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronLeft, ShoppingBag, Trash2 } from "lucide-react";
import { CartItem } from "@/cart/CartItem";
import { TableContextBanner } from "@/menu/TableContextBanner";
import { useCart } from "@/shared/hooks/useCart";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

function readStoredTableName(): string | undefined {
  try {
    const stored = sessionStorage.getItem("ventho_table_session");
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.tableName as string | undefined;
    }
  } catch {
    // ignore
  }
  return undefined;
}

export function CartPage() {
  const { slug, branchSlug } = useParams<{ slug: string; branchSlug: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tableParam = searchParams.get("table");
  const {
    items,
    vendorSlug,
    branchSlug: cartBranchSlug,
    total,
    itemCount,
    isEmpty,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const tableQuery = tableParam ? `?table=${tableParam}` : "";
  const storedTableName = readStoredTableName();

  const topBar = (
    <header className="flex items-center gap-3 px-3 pt-3.5 pb-2">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Volver"
        className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground shadow-rest transition-shadow hover:shadow-lift active:scale-95"
      >
        <ChevronLeft className="size-5" />
      </button>
      <h1 className="text-xl font-semibold text-foreground">Tu carrito</h1>
      <span className="ml-auto text-sm text-muted-foreground">
        {itemCount} {itemCount === 1 ? "producto" : "productos"}
      </span>
    </header>
  );

  // Empty cart (or cart belongs to a different vendor/branch)
  if (isEmpty || vendorSlug !== slug || (cartBranchSlug && cartBranchSlug !== branchSlug)) {
    return (
      <div className="flex min-h-screen flex-col">
        {topBar}
        <div className="grid flex-1 place-items-center px-6 pb-16 text-center">
          <div className="flex flex-col items-center">
            <div className="grid size-16 place-items-center rounded-2xl border border-border bg-card text-muted-foreground shadow-rest">
              <ShoppingBag className="size-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              Carrito vacío
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Todavía no agregaste nada al carrito.
            </p>
            {slug && branchSlug && (
              <Link
                to={`/m/${slug}/${branchSlug}${tableQuery}`}
                className="mt-5 text-sm font-semibold text-primary hover:underline"
              >
                Volver al menú
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col pb-36">
      {topBar}

      {/* Table context */}
      {tableParam && storedTableName && (
        <div className="px-3 pb-1.5">
          <TableContextBanner tableName={storedTableName} />
        </div>
      )}

      {/* Items */}
      <div className="flex flex-col gap-2 px-3 pt-1">
        {items.map((item) => (
          <CartItem
            key={item.lineId}
            item={item}
            onUpdateQuantity={updateQuantity}
            onRemove={removeItem}
          />
        ))}
      </div>

      {/* Clear cart */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={clearCart}
          className="inline-flex min-h-9 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Trash2 className="size-4" />
          Vaciar carrito
        </button>
      </div>

      {/* Sticky checkout bar — the one primary Fuego CTA */}
      <div
        className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] border-t border-border bg-background px-3 pt-3"
        style={{
          paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-lg font-bold tabular-nums text-foreground">
            {formatPrice(total)}
          </span>
        </div>
        <Link
          to={`/m/${slug}/${branchSlug}/checkout${tableQuery}`}
          className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-float transition-colors hover:bg-[#9A1E12]"
        >
          Ir al checkout
        </Link>
      </div>
    </div>
  );
}
