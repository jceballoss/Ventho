import { useMemo, useState } from "react";
import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Field, FieldLabel } from "@/shared/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { toDatetimeLocalValue } from "@/lib/utils";
import { Search, X } from "lucide-react";

export type PromotionFormData = {
  name: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  startsAt: number;
  endsAt: number | undefined;
  active: boolean;
  productIds: Id<"products">[];
  categoryIds: Id<"categories">[];
};

type EditingPromotion = {
  _id: Id<"promotions">;
  name: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  startsAt: number;
  endsAt?: number;
  active: boolean;
  productIds: Id<"products">[];
  categoryIds: Id<"categories">[];
};

type PromotionFormProps = {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
  categories: Doc<"categories">[];
  promotion?: EditingPromotion | null;
  onSubmit: (data: PromotionFormData) => Promise<void>;
  onCancel: () => void;
  submitLabel?: string;
};

function defaultStart(): string {
  return toDatetimeLocalValue(Date.now());
}

export function PromotionForm({
  vendorId,
  branchId,
  categories,
  promotion,
  onSubmit,
  onCancel,
  submitLabel = "Guardar",
}: PromotionFormProps) {
  const products = useQuery(api.products.listByVendor, {
    vendorId,
    branchId,
  });
  const taken = useQuery(api.promotions.getTakenTargets, {
    vendorId,
    branchId,
    excludePromotionId: promotion?._id,
  });

  const [name, setName] = useState(promotion?.name ?? "");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">(
    promotion?.discountType ?? "percentage",
  );
  const [discountValue, setDiscountValue] = useState(
    promotion?.discountValue != null ? String(promotion.discountValue) : "",
  );
  const [startsAt, setStartsAt] = useState(
    promotion ? toDatetimeLocalValue(promotion.startsAt) : defaultStart(),
  );
  const [hasEnd, setHasEnd] = useState(promotion?.endsAt != null);
  const [endsAt, setEndsAt] = useState(
    promotion?.endsAt != null ? toDatetimeLocalValue(promotion.endsAt) : "",
  );
  const [active, setActive] = useState(promotion?.active ?? true);

  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(
    new Set(promotion?.productIds ?? []),
  );
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    new Set(promotion?.categoryIds ?? []),
  );
  const [productSearch, setProductSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const takenProductIds = useMemo(
    () => new Set(taken?.productIds ?? []),
    [taken],
  );
  const takenCategoryIds = useMemo(
    () => new Set(taken?.categoryIds ?? []),
    [taken],
  );

  // Map categoryId -> productIds, to detect category-level conflicts.
  const productsByCategory = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of products ?? []) {
      const list = map.get(p.categoryId) ?? [];
      list.push(p._id);
      map.set(p.categoryId, list);
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = products ?? [];
    if (!q) return list;
    return list.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, productSearch]);

  function toggleProduct(id: string) {
    setSelectedProducts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleCategory(id: string) {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function categoryDisabledReason(categoryId: string): string | null {
    if (takenCategoryIds.has(categoryId)) return "Ya tiene promoción";
    const productsInCat = productsByCategory.get(categoryId) ?? [];
    if (productsInCat.some((pid) => takenProductIds.has(pid))) {
      return "Tiene productos con promoción";
    }
    return null;
  }

  function productDisabledReason(product: { _id: string; categoryId: string }):
    | string
    | null {
    if (takenProductIds.has(product._id)) return "Ya tiene promoción";
    if (takenCategoryIds.has(product.categoryId)) return "Categoría con promoción";
    if (selectedCategories.has(product.categoryId)) return "Incluido por categoría";
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("El nombre es obligatorio");
      return;
    }
    const value = Number(discountValue);
    if (!Number.isFinite(value) || value <= 0) {
      setError("El descuento debe ser mayor a cero");
      return;
    }
    if (discountType === "percentage" && value > 100) {
      setError("El porcentaje no puede superar 100%");
      return;
    }
    const startsAtMs = new Date(startsAt).getTime();
    if (Number.isNaN(startsAtMs)) {
      setError("Fecha de inicio inválida");
      return;
    }
    let endsAtMs: number | undefined;
    if (hasEnd) {
      endsAtMs = new Date(endsAt).getTime();
      if (Number.isNaN(endsAtMs)) {
        setError("Fecha de fin inválida");
        return;
      }
      if (endsAtMs <= startsAtMs) {
        setError("La fecha de fin debe ser posterior al inicio");
        return;
      }
    }
    if (selectedProducts.size === 0 && selectedCategories.size === 0) {
      setError("Selecciona al menos un producto o categoría");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        discountType,
        discountValue: value,
        startsAt: startsAtMs,
        endsAt: endsAtMs,
        active,
        productIds: [...selectedProducts] as Id<"products">[],
        categoryIds: [...selectedCategories] as Id<"categories">[],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSubmitting(false);
    }
  };

  const sortedCategories = [...categories].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field>
        <FieldLabel htmlFor="promo-name">Nombre *</FieldLabel>
        <Input
          id="promo-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej: Happy hour bebidas"
          className="h-11"
          autoFocus
          required
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor="promo-type">Tipo de descuento *</FieldLabel>
          <Select
            value={discountType}
            onValueChange={(v) =>
              setDiscountType((v ?? "percentage") as "percentage" | "fixed")
            }
            items={{ percentage: "Porcentaje (%)", fixed: "Monto fijo ($)" }}
          >
            <SelectTrigger id="promo-type" className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="percentage">Porcentaje (%)</SelectItem>
              <SelectItem value="fixed">Monto fijo ($)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="promo-value">
            {discountType === "percentage" ? "Porcentaje *" : "Monto a descontar *"}
          </FieldLabel>
          <Input
            id="promo-value"
            type="number"
            min="0"
            step="1"
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            placeholder={discountType === "percentage" ? "Ej: 20" : "Ej: 1000"}
            className="h-11"
            required
          />
        </Field>
      </div>

      <Field>
        <FieldLabel htmlFor="promo-start">Inicio *</FieldLabel>
        <Input
          id="promo-start"
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          className="h-11"
          required
        />
      </Field>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">Tiene fecha de fin</span>
          <Switch
            checked={hasEnd}
            onCheckedChange={setHasEnd}
            aria-label="Tiene fecha de fin"
          />
        </div>
        {hasEnd && (
          <Input
            id="promo-end"
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className="h-11"
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Activa</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Visible en el menú durante su vigencia.
          </p>
        </div>
        <Switch checked={active} onCheckedChange={setActive} aria-label="Activa" />
      </div>

      {/* Categories */}
      <div className="space-y-2">
        <FieldLabel>Categorías completas</FieldLabel>
        {sortedCategories.length === 0 ? (
          <p className="text-xs text-muted-foreground">No hay categorías.</p>
        ) : (
          <div className="rounded-md border divide-y max-h-40 overflow-y-auto">
            {sortedCategories.map((cat) => {
              const reason = categoryDisabledReason(cat._id);
              const disabled = reason !== null && !selectedCategories.has(cat._id);
              return (
                <label
                  key={cat._id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${
                    disabled ? "opacity-50" : "cursor-pointer"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="rounded"
                      checked={selectedCategories.has(cat._id)}
                      disabled={disabled}
                      onChange={() => toggleCategory(cat._id)}
                    />
                    {cat.name}
                  </span>
                  {disabled && reason && (
                    <span className="text-xs text-muted-foreground">{reason}</span>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Products */}
      <div className="space-y-2">
        <FieldLabel>Productos individuales</FieldLabel>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Buscar producto..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            className="pl-9 pr-9 h-10"
          />
          {productSearch && (
            <button
              type="button"
              onClick={() => setProductSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Limpiar búsqueda"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        {products === undefined ? (
          <p className="text-xs text-muted-foreground">Cargando productos...</p>
        ) : filteredProducts.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No se encontraron productos.
          </p>
        ) : (
          <div className="rounded-md border divide-y max-h-48 overflow-y-auto">
            {filteredProducts.map((product) => {
              const reason = productDisabledReason(product);
              const disabled = reason !== null && !selectedProducts.has(product._id);
              return (
                <label
                  key={product._id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${
                    disabled ? "opacity-50" : "cursor-pointer"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      className="rounded shrink-0"
                      checked={selectedProducts.has(product._id)}
                      disabled={disabled}
                      onChange={() => toggleProduct(product._id)}
                    />
                    <span className="truncate">{product.name}</span>
                  </span>
                  {disabled && reason ? (
                    <span className="text-xs text-muted-foreground shrink-0">
                      {reason}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                      ${product.price.toLocaleString("es")}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end gap-3 pt-1">
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          size="touch"
          disabled={submitting}
          className="hover:bg-primary/90"
        >
          {submitting ? "Guardando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
