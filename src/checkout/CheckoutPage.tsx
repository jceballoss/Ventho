import { useState, useEffect, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useQuery, useMutation, useConvexAuth } from "@/lib/convex";
import { ChevronLeft, Loader2, Wallet, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { TableContextBanner } from "@/menu/TableContextBanner";
import { cn } from "@/lib/utils";
import { useCart } from "@/shared/hooks/useCart";
import type { Id } from "../../convex/_generated/dataModel";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

type PaymentMethod = "cash" | "mercadopago";

export function CheckoutPage() {
  const { slug, branchSlug } = useParams<{ slug: string; branchSlug: string }>();
  const navigate = useNavigate();
  const { vendorId, vendorSlug, branchId: cartBranchId, items, total, clearCart } = useCart();
  const { isAuthenticated } = useConvexAuth();

  // Auth mutations
  const placeOrder = useMutation(api.orders.placeOrder);
  const createPreferenceForCustomer = useMutation(
    api.mercadopago.createPreferenceForCustomer,
  );
  const createPendingOrder = useMutation(api.mercadopago.createPendingOrder);

  // Guest mutations
  const placeGuestOrder = useMutation(api.orders.placeGuestOrder);
  const createGuestPreference = useMutation(
    api.mercadopago.createGuestPreference,
  );
  const createGuestPendingOrder = useMutation(
    api.mercadopago.createGuestPendingOrder,
  );

  // Fetch vendor data to check Mercado Pago config
  const vendor = useQuery(
    api.vendors.getBySlug,
    slug ? { slug } : "skip",
  );

  const [pickupName, setPickupName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");

  // --- Table context ---
  const [searchParams] = useSearchParams();
  const tableIdParam = searchParams.get("table");

  const [tableSessionId, setTableSessionId] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("ventho_table_session");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.tableSessionId) {
          setTableSessionId(parsed.tableSessionId);
          setTableName(parsed.tableName ?? null);
        }
      }
    } catch {
      // Corrupted data, ignore
    }
  }, []);

  const isTableOrder = tableSessionId !== null;

  const tableOrderArgs =
    isTableOrder && tableSessionId
      ? {
          tableSessionId: tableSessionId as Id<"tableSessions">,
          isTableOrder: true as const,
        }
      : {};

  // Build display name: prepend table name for table orders
  function buildPickupName(name: string): string {
    if (isTableOrder && tableName) {
      return `Mesa ${tableName} - ${name}`;
    }
    return name;
  }
  // --- End table context ---

  const mpConnected = vendor?.config?.mercadoPago?.connected ?? false;
  const paymentMode = vendor?.config?.paymentMode ?? "pay_after";

  const tableQuery = tableIdParam ? `?table=${tableIdParam}` : "";

  // Redirect if cart doesn't match current vendor
  if (!vendorId || vendorSlug !== slug || items.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        <header className="flex items-center gap-3 px-3 pt-3.5 pb-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Volver"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground shadow-rest transition-shadow hover:shadow-lift active:scale-95"
          >
            <ChevronLeft className="size-5" />
          </button>
          <h1 className="text-xl font-semibold text-foreground">Checkout</h1>
        </header>
        <div className="grid flex-1 place-items-center px-6 pb-16 text-center">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              No hay pedido para mostrar
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tu carrito está vacío o no coincide con este negocio.
            </p>
            {slug && branchSlug && (
              <Link
                to={`/m/${slug}/${branchSlug}${tableQuery}`}
                className="mt-5 inline-block text-sm font-semibold text-primary hover:underline"
              >
                Volver al menú
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const orderItems = items.map((i) => ({
    productId: i.productId,
    productName: i.productName,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    subtotal: i.unitPrice * i.quantity,
    notes: i.notes,
    selectedOptionIds: i.options?.map((o) => o.optionId),
  }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (!vendorId) return;

    if (!pickupName.trim()) {
      toast.error("El nombre para retirar es obligatorio");
      return;
    }

    const finalPickupName = buildPickupName(pickupName.trim());

    setSubmitting(true);
    try {
      if (paymentMethod === "mercadopago") {
        // --- Mercado Pago flow ---
        const externalRef = `${vendorId}:pending`;

        if (paymentMode === "pay_first") {
          // pay_first: create pending order BEFORE preference
          if (isAuthenticated) {
            const preference = await createPreferenceForCustomer({
              vendorId,
              items: orderItems.map((i) => ({
                id: i.productId,
                title: i.productName,
                quantity: i.quantity,
                unit_price: i.unitPrice,
                currency_id: "ARS",
              })),
              externalReference: externalRef,
            });

            await createPendingOrder({
              vendorId,
              items: orderItems,
              pickupName: finalPickupName,
              customerPhone: customerPhone.trim() || undefined,
              note: note.trim() || undefined,
              mpPreferenceId: preference.id,
              ...tableOrderArgs,
            });

            clearCart();
            toast.success("Redirigiendo a Mercado Pago...");
            window.location.href = preference.init_point;
          } else {
            const preference = await createGuestPreference({
              vendorId,
              items: orderItems.map((i) => ({
                id: i.productId,
                title: i.productName,
                quantity: i.quantity,
                unit_price: i.unitPrice,
                currency_id: "ARS",
              })),
              externalReference: externalRef,
            });

            await createGuestPendingOrder({
              vendorId,
              items: orderItems,
              pickupName: finalPickupName,
              customerPhone: customerPhone.trim() || undefined,
              note: note.trim() || undefined,
              mpPreferenceId: preference.id,
              ...tableOrderArgs,
            });

            clearCart();
            toast.success("Redirigiendo a Mercado Pago...");
            window.location.href = preference.init_point;
          }
        } else {
          // pay_after: create order first, then preference, then redirect
          if (isAuthenticated) {
            const result = await placeOrder({
              vendorId,
              branchId: cartBranchId,
              items: orderItems,
              pickupName: finalPickupName,
              customerPhone: customerPhone.trim() || undefined,
              note: note.trim() || undefined,
              paymentMethod: "mercadopago",
              ...tableOrderArgs,
            });

            const preference = await createPreferenceForCustomer({
              vendorId,
              items: orderItems.map((i) => ({
                id: i.productId,
                title: i.productName,
                quantity: i.quantity,
                unit_price: i.unitPrice,
                currency_id: "ARS",
              })),
              externalReference: `${vendorId}:${result.orderId}`,
            });

            clearCart();
            toast.success("Redirigiendo a Mercado Pago...");
            window.location.href = preference.init_point;
          } else {
            const result = await placeGuestOrder({
              vendorId,
              branchId: cartBranchId,
              items: orderItems,
              pickupName: finalPickupName,
              customerPhone: customerPhone.trim() || undefined,
              note: note.trim() || undefined,
              paymentMethod: "mercadopago",
              ...tableOrderArgs,
            });

            const preference = await createGuestPreference({
              vendorId,
              items: orderItems.map((i) => ({
                id: i.productId,
                title: i.productName,
                quantity: i.quantity,
                unit_price: i.unitPrice,
                currency_id: "ARS",
              })),
              externalReference: `${vendorId}:${result.orderId}`,
            });

            clearCart();
            toast.success("Redirigiendo a Mercado Pago...");
            window.location.href = preference.init_point;
          }
        }
        return;
      }

      // --- Cash flow ---
      if (isAuthenticated) {
        const result = await placeOrder({
          vendorId,
          branchId: cartBranchId,
          items: orderItems,
          pickupName: finalPickupName,
          customerPhone: customerPhone.trim() || undefined,
          note: note.trim() || undefined,
          ...tableOrderArgs,
        });

        clearCart();
        toast.success("¡Pedido realizado con éxito!");
        navigate(`/order/${result.orderId}`);
      } else {
        const result = await placeGuestOrder({
          vendorId,
          branchId: cartBranchId,
          items: orderItems,
          pickupName: finalPickupName,
          customerPhone: customerPhone.trim() || undefined,
          note: note.trim() || undefined,
          ...tableOrderArgs,
        });

        clearCart();
        toast.success("¡Pedido realizado con éxito!");
        navigate(`/order/${result.orderId}`);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Error al realizar el pedido";

      if (message.includes("no está recibiendo pedidos")) {
        toast.error("El negocio no está recibiendo pedidos en este momento");
        navigate(`/m/${slug}/${branchSlug ?? "principal"}${tableIdParam ? `?table=${tableIdParam}` : ""}`);
      } else {
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const isMercadoPago = paymentMethod === "mercadopago";
  const submitLabel = isMercadoPago ? "Ir a pagar" : "Realizar pedido";

  return (
    <form onSubmit={handleSubmit} className="flex min-h-screen flex-col pb-40">
      {/* Header */}
      <header className="flex items-center gap-3 px-3 pt-3.5 pb-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Volver al carrito"
          className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground shadow-rest transition-shadow hover:shadow-lift active:scale-95"
        >
          <ChevronLeft className="size-5" />
        </button>
        <h1 className="text-xl font-semibold text-foreground">Checkout</h1>
      </header>

      {/* Table context */}
      {isTableOrder && tableName && (
        <div className="px-3 pb-1.5">
          <TableContextBanner tableName={tableName} />
        </div>
      )}

      <div className="flex flex-col gap-3 px-3 pt-1">
        {/* Order summary */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-rest">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">
              Resumen del pedido
            </h2>
            <Link
              to={`/m/${slug}/${branchSlug}/cart${tableQuery}`}
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Editar
            </Link>
          </div>
          <div className="space-y-2">
            {items.map((item) => {
              const optionsLabel = item.options
                ?.map((o) => o.optionName)
                .join(", ");
              return (
                <div
                  key={item.lineId}
                  className="flex items-start justify-between gap-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-muted-foreground">
                      {item.quantity}x {item.productName}
                    </span>
                    {optionsLabel && (
                      <span className="block truncate text-xs text-muted-foreground/80">
                        {optionsLabel}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-medium tabular-nums text-foreground">
                    {formatPrice(item.unitPrice * item.quantity)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <span className="text-sm font-semibold text-foreground">Total</span>
            <span className="text-lg font-bold tabular-nums text-foreground">
              {formatPrice(total)}
            </span>
          </div>
        </section>

        {/* Customer info */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-rest">
          <h2 className="mb-3 text-base font-semibold text-foreground">
            Datos para el retiro
          </h2>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="pickupName">Nombre para retirar *</Label>
              <Input
                id="pickupName"
                placeholder="Ej: Juan Pérez"
                value={pickupName}
                onChange={(e) => setPickupName(e.target.value)}
                required
                className="h-11 bg-card!"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customerPhone">Teléfono (opcional)</Label>
              <Input
                id="customerPhone"
                type="tel"
                placeholder="Ej: 11 1234-5678"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="h-11 bg-card!"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="note">Nota para el negocio (opcional)</Label>
              <Input
                id="note"
                placeholder="Ej: Sin cebolla por favor"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-11 bg-card!"
              />
            </div>
          </div>
        </section>

        {/* Payment method */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-rest">
          <h2 className="mb-3 text-base font-semibold text-foreground">
            Método de pago
          </h2>
          <div className="space-y-2">
            <PaymentOption
              icon={<Wallet className="size-5" />}
              title="Efectivo"
              description="Se paga al retirar el pedido"
              value="cash"
              checked={paymentMethod === "cash"}
              onSelect={() => setPaymentMethod("cash")}
            />
            {mpConnected && (
              <PaymentOption
                icon={<CreditCard className="size-5" />}
                title="Mercado Pago"
                description="Paga en línea con tarjeta o transferencia"
                value="mercadopago"
                checked={paymentMethod === "mercadopago"}
                onSelect={() => setPaymentMethod("mercadopago")}
              />
            )}
          </div>
        </section>
      </div>

      {/* Sticky action bar — the one primary Fuego CTA */}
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
        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-float transition-colors hover:bg-[#9A1E12] disabled:opacity-70"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Realizando pedido...
            </>
          ) : (
            submitLabel
          )}
        </button>
      </div>
    </form>
  );
}

interface PaymentOptionProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  value: PaymentMethod;
  checked: boolean;
  onSelect: () => void;
}

function PaymentOption({
  icon,
  title,
  description,
  value,
  checked,
  onSelect,
}: PaymentOptionProps) {
  return (
    <label
      className={cn(
        "flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border-2 p-3 transition-colors",
        checked
          ? "border-primary bg-accent"
          : "border-border hover:bg-secondary/50",
      )}
    >
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border-2",
          checked ? "border-primary" : "border-border",
        )}
      >
        {checked && <span className="size-2.5 rounded-full bg-primary" />}
      </span>
    </label>
  );
}
