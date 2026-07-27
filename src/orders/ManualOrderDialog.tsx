import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
  DrawerFooter,
} from "@/shared/ui/drawer";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
  Wallet,
  CreditCard,
  ArrowLeftRight,
  X,
  ChevronLeft,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/orders/useIsDesktop";
import {
  ProductOptionsPicker,
  buildDefaultSelection,
  isOptionSelectionValid,
  type OptionSelection,
} from "@/menu/ProductOptionsPicker";
import { computeLineId, type CartLineOption } from "@/shared/hooks/useCart";

type PaymentMethod = "cash" | "mercadopago" | "transfer";

type ManualLine = {
  lineId: string;
  productId: Id<"products">;
  productName: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
  options?: CartLineOption[];
};

type CatalogProduct = {
  _id: Id<"products">;
  name: string;
  price: number;
  description?: string;
  imageUrl: string | null;
  stockEnabled: boolean;
  currentStock?: number;
  hasOptions: boolean;
  promotion: { discountedPrice: number } | null;
};

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

function productUnitPrice(product: CatalogProduct): number {
  if (
    product.promotion != null &&
    product.promotion.discountedPrice < product.price
  ) {
    return product.promotion.discountedPrice;
  }
  return product.price;
}

interface ManualOrderDialogProps {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
  mpConnected?: boolean;
  open: boolean;
  onClose: () => void;
  onCreated: (orderId: Id<"orders">) => void;
}

export function ManualOrderDialog({
  vendorId,
  branchId,
  mpConnected = false,
  open,
  onClose,
  onCreated,
}: ManualOrderDialogProps) {
  const isDesktop = useIsDesktop();
  const createManual = useMutation(api.orders.createManual);

  const catalog = useQuery(
    api.orders.getManualOrderCatalog,
    open ? { vendorId, branchId } : "skip",
  );
  const tableSessions = useQuery(
    api.tableSessions.listActiveByVendor,
    open ? { vendorId, branchId } : "skip",
  );

  const [lines, setLines] = useState<ManualLine[]>([]);
  const [pickupName, setPickupName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [note, setNote] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [tableSessionId, setTableSessionId] = useState<string>("none");
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Product configure step
  const [configuring, setConfiguring] = useState<CatalogProduct | null>(null);
  const [configQty, setConfigQty] = useState(1);
  const [configNotes, setConfigNotes] = useState("");
  const [configSelection, setConfigSelection] = useState<OptionSelection>({});

  const optionGroups = useQuery(
    api.productOptions.getForProduct,
    configuring ? { productId: configuring._id } : "skip",
  );

  const reset = useCallback(() => {
    setLines([]);
    setPickupName("");
    setCustomerPhone("");
    setNote("");
    setCouponCode("");
    setPaymentMethod("cash");
    setTableSessionId("none");
    setSearch("");
    setSubmitting(false);
    setConfiguring(null);
    setConfigQty(1);
    setConfigNotes("");
    setConfigSelection({});
  }, []);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        reset();
        onClose();
      }
    },
    [onClose, reset],
  );

  useEffect(() => {
    if (optionGroups === undefined) return;
    setConfigSelection(buildDefaultSelection(optionGroups));
  }, [optionGroups, configuring?._id]);

  const selectedTable = useMemo(() => {
    if (tableSessionId === "none" || !tableSessions) return null;
    return (
      tableSessions.find((s) => s._id === tableSessionId) ?? null
    );
  }, [tableSessionId, tableSessions]);

  const total = useMemo(
    () => lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
    [lines],
  );

  const filteredCategories = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    if (!q) return catalog.categories;
    return catalog.categories
      .map((cat) => ({
        ...cat,
        products: cat.products.filter((p) =>
          p.name.toLowerCase().includes(q),
        ),
      }))
      .filter((cat) => cat.products.length > 0);
  }, [catalog, search]);

  const selectedOptions = useMemo<CartLineOption[]>(() => {
    if (!optionGroups) return [];
    const result: CartLineOption[] = [];
    for (const group of optionGroups) {
      const chosen = configSelection[group._id] ?? [];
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
  }, [optionGroups, configSelection]);

  const configValid = useMemo(() => {
    if (!configuring) return false;
    if (optionGroups === undefined) return false;
    return isOptionSelectionValid(optionGroups, configSelection);
  }, [configuring, optionGroups, configSelection]);

  const configUnitPrice = useMemo(() => {
    if (!configuring) return 0;
    const base = productUnitPrice(configuring);
    const delta = selectedOptions.reduce((s, o) => s + o.priceDelta, 0);
    return base + delta;
  }, [configuring, selectedOptions]);

  function startConfigure(product: CatalogProduct) {
    setConfiguring(product);
    setConfigQty(1);
    setConfigNotes("");
    setConfigSelection({});
  }

  function cancelConfigure() {
    setConfiguring(null);
    setConfigQty(1);
    setConfigNotes("");
    setConfigSelection({});
  }

  function addConfiguredLine() {
    if (!configuring || !configValid) {
      toast.error("Selecciona las opciones requeridas");
      return;
    }
    const options =
      selectedOptions.length > 0 ? selectedOptions : undefined;
    const lineId = computeLineId(configuring._id, options);
    const notes = configNotes.trim() || undefined;

    setLines((prev) => {
      const existing = prev.find((l) => l.lineId === lineId);
      if (existing) {
        return prev.map((l) =>
          l.lineId === lineId
            ? { ...l, quantity: l.quantity + configQty }
            : l,
        );
      }
      return [
        ...prev,
        {
          lineId,
          productId: configuring._id,
          productName: configuring.name,
          unitPrice: configUnitPrice,
          quantity: configQty,
          notes,
          options,
        },
      ];
    });
    cancelConfigure();
  }

  function updateLineQty(lineId: string, quantity: number) {
    if (quantity <= 0) {
      setLines((prev) => prev.filter((l) => l.lineId !== lineId));
      return;
    }
    setLines((prev) =>
      prev.map((l) => (l.lineId === lineId ? { ...l, quantity } : l)),
    );
  }

  function removeLine(lineId: string) {
    setLines((prev) => prev.filter((l) => l.lineId !== lineId));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (lines.length === 0) {
      toast.error("Agrega al menos un producto");
      return;
    }
    if (!pickupName.trim()) {
      toast.error("El nombre para retirar es obligatorio");
      return;
    }

    const tableName = selectedTable?.table?.name;
    const finalPickupName =
      selectedTable && tableName
        ? `Mesa ${tableName} - ${pickupName.trim()}`
        : pickupName.trim();

    setSubmitting(true);
    try {
      const result = await createManual({
        vendorId,
        branchId,
        items: lines.map((l) => ({
          productId: l.productId,
          productName: l.productName,
          quantity: l.quantity,
          unitPrice: 0,
          subtotal: 0,
          notes: l.notes,
          selectedOptionIds: l.options?.map((o) => o.optionId),
        })),
        pickupName: finalPickupName,
        customerPhone: customerPhone.trim() || undefined,
        note: note.trim() || undefined,
        paymentMethod,
        tableSessionId:
          tableSessionId !== "none"
            ? (tableSessionId as Id<"tableSessions">)
            : undefined,
        isTableOrder: tableSessionId !== "none" ? true : undefined,
        couponCode: couponCode.trim() || undefined,
      });

      toast.success(`Pedido #${result.orderNumber} creado`);
      reset();
      onClose();
      onCreated(result.orderId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Error al crear el pedido";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  const formBody = (
    <form
      id="manual-order-form"
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
    >
      {configuring ? (
        <ConfigureProductStep
          product={configuring}
          optionGroups={optionGroups}
          selection={configSelection}
          onSelectionChange={setConfigSelection}
          qty={configQty}
          onQtyChange={setConfigQty}
          notes={configNotes}
          onNotesChange={setConfigNotes}
          unitPrice={configUnitPrice}
          valid={configValid}
          onBack={cancelConfigure}
          onAdd={addConfiguredLine}
        />
      ) : (
        <div
          className={cn(
            "flex min-h-0 flex-1 gap-0",
            isDesktop ? "flex-row" : "flex-col overflow-y-auto",
          )}
        >
          {/* Catalog */}
          <div
            className={cn(
              "flex min-h-0 flex-col border-border",
              isDesktop
                ? "w-1/2 border-r px-4 py-3"
                : "border-b px-4 py-3",
            )}
          >
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto…"
                className="h-10 bg-card! pl-9"
              />
            </div>
            <div
              className={cn(
                "min-h-0 space-y-4",
                isDesktop ? "flex-1 overflow-y-auto" : "max-h-[220px] overflow-y-auto",
              )}
            >
              {catalog === undefined ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : filteredCategories.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No hay productos disponibles
                </p>
              ) : (
                filteredCategories.map((cat) => (
                  <div key={cat._id}>
                    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {cat.name}
                    </h3>
                    <ul className="space-y-1">
                      {cat.products.map((product) => {
                        const price = productUnitPrice(product);
                        const hasPromo =
                          product.promotion != null &&
                          product.promotion.discountedPrice < product.price;
                        return (
                          <li key={product._id}>
                            <button
                              type="button"
                              onClick={() => startConfigure(product)}
                              className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-secondary/60"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {product.name}
                                </p>
                                {product.hasOptions && (
                                  <p className="text-[11px] text-muted-foreground">
                                    Con opciones
                                  </p>
                                )}
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-sm font-semibold tabular-nums">
                                  {formatPrice(price)}
                                </p>
                                {hasPromo && (
                                  <p className="text-[11px] text-muted-foreground line-through tabular-nums">
                                    {formatPrice(product.price)}
                                  </p>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Summary + customer data */}
          <div
            className={cn(
              "flex min-h-0 flex-col gap-4 px-4 py-3",
              isDesktop ? "w-1/2 overflow-y-auto" : "",
            )}
          >
            {/* Lines */}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Pedido
              </h3>
              {lines.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                  Selecciona un producto para agregarlo
                </p>
              ) : (
                <ul className="space-y-2">
                  {lines.map((line) => (
                    <li
                      key={line.lineId}
                      className="rounded-[10px] border border-border bg-card p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground">
                            {line.productName}
                          </p>
                          {line.options && line.options.length > 0 && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {line.options.map((o) => o.optionName).join(", ")}
                            </p>
                          )}
                          {line.notes && (
                            <p className="mt-0.5 text-xs italic text-muted-foreground">
                              {line.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeLine(line.lineId)}
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                          aria-label="Quitar"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/50 p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateLineQty(line.lineId, line.quantity - 1)
                            }
                            className="grid size-7 place-items-center rounded-full hover:bg-card"
                            aria-label="Menos"
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="min-w-6 text-center text-sm font-semibold tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateLineQty(line.lineId, line.quantity + 1)
                            }
                            className="grid size-7 place-items-center rounded-full hover:bg-card"
                            aria-label="Más"
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatPrice(line.unitPrice * line.quantity)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {lines.length > 0 && (
                <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                  <span className="text-sm font-medium text-muted-foreground">
                    Total
                  </span>
                  <span className="text-lg font-bold tabular-nums">
                    {formatPrice(total)}
                  </span>
                </div>
              )}
            </section>

            {/* Customer */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">
                Datos para el retiro
              </h3>
              <div className="space-y-1.5">
                <Label htmlFor="manual-pickupName">Nombre para retirar *</Label>
                <Input
                  id="manual-pickupName"
                  placeholder="Ej: Juan Pérez"
                  value={pickupName}
                  onChange={(e) => setPickupName(e.target.value)}
                  required
                  className="h-11 bg-card!"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-phone">Teléfono (opcional)</Label>
                <Input
                  id="manual-phone"
                  type="tel"
                  placeholder="Ej: 11 1234-5678"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="h-11 bg-card!"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-note">Nota (opcional)</Label>
                <Input
                  id="manual-note"
                  placeholder="Ej: Sin cebolla"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="h-11 bg-card!"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-coupon">Cupón (opcional)</Label>
                <Input
                  id="manual-coupon"
                  placeholder="Ej: VERANO10"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="h-11 bg-card!"
                />
              </div>
            </section>

            {/* Table */}
            <section className="space-y-1.5">
              <Label htmlFor="manual-table">Mesa (opcional)</Label>
              <Select
                value={tableSessionId}
                onValueChange={(v) => setTableSessionId(v ?? "none")}
              >
                <SelectTrigger id="manual-table" className="h-11 w-full bg-card!">
                  <SelectValue placeholder="Sin mesa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin mesa</SelectItem>
                  {(tableSessions ?? []).map((session) => (
                    <SelectItem key={session._id} value={session._id}>
                      Mesa {session.table?.name ?? "—"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {tableSessions !== undefined && tableSessions.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No hay mesas con sesión activa
                </p>
              )}
            </section>

            {/* Payment */}
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Método de pago
              </h3>
              <p className="text-xs text-muted-foreground">
                El pedido entra como nuevo; confirma el pago desde el detalle del
                pedido.
              </p>
              <div className="space-y-2">
                <PaymentOption
                  icon={<Wallet className="size-5" />}
                  title="Efectivo"
                  description="Se cobra al entregar / retirar"
                  value="cash"
                  checked={paymentMethod === "cash"}
                  onSelect={() => setPaymentMethod("cash")}
                />
                <PaymentOption
                  icon={<ArrowLeftRight className="size-5" />}
                  title="Transferencia"
                  description="Transferencia bancaria"
                  value="transfer"
                  checked={paymentMethod === "transfer"}
                  onSelect={() => setPaymentMethod("transfer")}
                />
                {mpConnected && (
                  <PaymentOption
                    icon={<CreditCard className="size-5" />}
                    title="Mercado Pago"
                    description="Pago con Mercado Pago (sin link)"
                    value="mercadopago"
                    checked={paymentMethod === "mercadopago"}
                    onSelect={() => setPaymentMethod("mercadopago")}
                  />
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </form>
  );

  const submitDisabled =
    submitting ||
    lines.length === 0 ||
    !pickupName.trim() ||
    configuring !== null;

  const footer = (
    <div className="flex w-full items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">Total</p>
        <p className="text-lg font-bold tabular-nums leading-tight">
          {formatPrice(total)}
        </p>
      </div>
      <Button
        type="submit"
        form="manual-order-form"
        disabled={submitDisabled}
        size="touch"
        className="min-w-[140px] font-semibold hover:bg-[#9A1E12]"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Creando…
          </>
        ) : (
          "Crear pedido"
        )}
      </Button>
    </div>
  );

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="flex max-h-[90vh] w-full max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
          showCloseButton
        >
          <DialogHeader className="border-b border-border px-5 py-4">
            <DialogTitle className="text-base font-semibold">
              Nuevo pedido manual
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Pedidos por teléfono, mostrador u on-the-fly
            </DialogDescription>
          </DialogHeader>
          {formBody}
          {!configuring && (
            <div className="border-t border-border bg-muted/40 px-5 py-3">
              {footer}
            </div>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer
      open={open}
      onOpenChange={handleOpenChange}
      direction="bottom"
      modal
    >
      <DrawerPortal>
        <DrawerOverlay className="fixed inset-0 z-40 bg-black/30 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DrawerContent className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92vh] flex-col rounded-t-[14px] bg-card outline-none data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom">
          <div className="flex justify-center pt-3 pb-1">
            <div className="h-1.5 w-12 rounded-full bg-muted" />
          </div>
          <DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3">
            <div>
              <DrawerTitle className="text-base font-semibold">
                Nuevo pedido manual
              </DrawerTitle>
              <DrawerDescription className="text-xs text-muted-foreground">
                Teléfono, mostrador u on-the-fly
              </DrawerDescription>
            </div>
            <DrawerClose asChild>
              <button
                type="button"
                className="grid size-9 place-items-center rounded-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Cerrar"
              >
                <X className="size-4" />
              </button>
            </DrawerClose>
          </DrawerHeader>
          {formBody}
          {!configuring && (
            <DrawerFooter className="border-t border-border px-4 py-3">
              {footer}
            </DrawerFooter>
          )}
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}

function ConfigureProductStep({
  product,
  optionGroups,
  selection,
  onSelectionChange,
  qty,
  onQtyChange,
  notes,
  onNotesChange,
  unitPrice,
  valid,
  onBack,
  onAdd,
}: {
  product: CatalogProduct;
  optionGroups:
    | Array<{
        _id: Id<"optionGroups">;
        name: string;
        selectionType: "single" | "multi";
        required: boolean;
        minSelect?: number;
        maxSelect?: number;
        options: Array<{
          _id: Id<"options">;
          name: string;
          priceDelta: number;
          available: boolean;
        }>;
      }>
    | undefined;
  selection: OptionSelection;
  onSelectionChange: (s: OptionSelection) => void;
  qty: number;
  onQtyChange: (n: number) => void;
  notes: string;
  onNotesChange: (n: string) => void;
  unitPrice: number;
  valid: boolean;
  onBack: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          className="grid size-9 place-items-center rounded-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Volver al catálogo"
        >
          <ChevronLeft className="size-5" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {product.name}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatPrice(productUnitPrice(product))}
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {optionGroups === undefined ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ProductOptionsPicker
            optionGroups={optionGroups}
            selection={selection}
            onSelectionChange={onSelectionChange}
          />
        )}

        <div className="space-y-1.5">
          <Label htmlFor="item-note">Nota del ítem (opcional)</Label>
          <Input
            id="item-note"
            placeholder="Ej: Poco picante"
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            className="h-11 bg-card!"
          />
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-border px-4 py-3">
        <div className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/50 p-0.5">
          <button
            type="button"
            onClick={() => onQtyChange(Math.max(1, qty - 1))}
            className="grid size-9 place-items-center rounded-full hover:bg-card"
            aria-label="Menos"
          >
            <Minus className="size-4" />
          </button>
          <span className="min-w-7 text-center text-sm font-bold tabular-nums">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => onQtyChange(qty + 1)}
            className="grid size-9 place-items-center rounded-full hover:bg-card"
            aria-label="Más"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <Button
          type="button"
          disabled={!valid || optionGroups === undefined}
          onClick={onAdd}
          className="flex-1 font-semibold hover:bg-[#9A1E12]"
          size="touch"
        >
          {valid ? (
            <>
              Agregar · {formatPrice(unitPrice * qty)}
            </>
          ) : (
            "Selecciona las opciones"
          )}
        </Button>
      </div>
    </div>
  );
}

function PaymentOption({
  icon,
  title,
  description,
  value,
  checked,
  onSelect,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  value: PaymentMethod;
  checked: boolean;
  onSelect: () => void;
}) {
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
        name="manualPaymentMethod"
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
