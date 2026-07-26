import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useState } from "react";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Card, CardContent } from "@/shared/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, AlertTriangle, Boxes } from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

export function InventoryPage() {
  const { vendor, branch, isLoading } = useActiveBranch();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }
  if (!vendor) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        No hay un negocio activo.
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <Boxes className="size-6 text-primary" />
        <div>
          <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.01em]">
            Inventario
          </h1>
          <p className="text-sm text-muted-foreground">
            Insumos, recetas y proyección de stock vendible
          </p>
        </div>
      </div>

      <Tabs defaultValue="ingredients">
        <TabsList>
          <TabsTrigger value="ingredients">Insumos</TabsTrigger>
          <TabsTrigger value="recipes">Recetas</TabsTrigger>
          <TabsTrigger value="projection">Proyección</TabsTrigger>
        </TabsList>

        <TabsContent value="ingredients" className="mt-4">
          <IngredientsTab vendorId={vendor._id} branchId={branch?._id} />
        </TabsContent>
        <TabsContent value="recipes" className="mt-4">
          <RecipesTab vendorId={vendor._id} branchId={branch?._id} />
        </TabsContent>
        <TabsContent value="projection" className="mt-4">
          <ProjectionTab vendorId={vendor._id} branchId={branch?._id} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function IngredientsTab({
  vendorId,
  branchId,
}: {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
}) {
  const ingredients = useQuery(api.inventory.listIngredients, { vendorId, branchId });
  const create = useMutation(api.inventory.createIngredient);
  const move = useMutation(api.inventory.recordMovement);
  const deactivate = useMutation(api.inventory.deactivateIngredient);

  const [name, setName] = useState("");
  const [unit, setUnit] = useState("g");
  const [qty, setQty] = useState("");
  const [threshold, setThreshold] = useState("");
  const [moveQty, setMoveQty] = useState<Record<string, string>>({});

  async function handleCreate() {
    if (!name.trim()) {
      toast.error("Ingresá un nombre");
      return;
    }
    try {
      await create({
        vendorId,
        branchId,
        name,
        unit,
        currentQuantity: Number(qty) || 0,
        lowStockThreshold: threshold === "" ? undefined : Number(threshold),
      });
      setName("");
      setQty("");
      setThreshold("");
      toast.success("Insumo agregado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear");
    }
  }

  async function handleMove(
    ingredientId: Id<"ingredients">,
    type: "purchase" | "waste",
  ) {
    const raw = moveQty[ingredientId] ?? "";
    const q = Number(raw);
    if (!q || q <= 0) {
      toast.error("Ingresá una cantidad");
      return;
    }
    try {
      await move({ ingredientId, type, quantity: q });
      setMoveQty((prev) => ({ ...prev, [ingredientId]: "" }));
      toast.success(type === "purchase" ? "Compra registrada" : "Merma registrada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar");
    }
  }

  return (
    <div className="space-y-4">
      {/* Alta de insumo */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="flex-1 min-w-[160px]">
            <label className="text-xs text-muted-foreground">Nombre</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Harina" className="h-10" />
          </div>
          <div className="w-24">
            <label className="text-xs text-muted-foreground">Unidad</label>
            <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="g" className="h-10" />
          </div>
          <div className="w-28">
            <label className="text-xs text-muted-foreground">Stock inicial</label>
            <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="h-10" />
          </div>
          <div className="w-28">
            <label className="text-xs text-muted-foreground">Umbral bajo</label>
            <Input type="number" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="h-10" />
          </div>
          <Button onClick={handleCreate} className="h-10">
            <Plus className="size-4" /> Agregar
          </Button>
        </CardContent>
      </Card>

      {/* Lista de insumos */}
      {ingredients === undefined ? (
        <div className="animate-pulse space-y-2">
          <div className="h-14 rounded-lg bg-muted" />
          <div className="h-14 rounded-lg bg-muted" />
        </div>
      ) : ingredients.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Todavía no cargaste insumos.
        </p>
      ) : (
        <div className="space-y-2">
          {ingredients.map((ing) => {
            const low =
              ing.lowStockThreshold !== undefined &&
              ing.currentQuantity <= ing.lowStockThreshold;
            return (
              <div
                key={ing._id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3"
              >
                <div className="min-w-[140px] flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{ing.name}</span>
                    {low && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-cancelled-light)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-cancelled)]">
                        <AlertTriangle className="size-3" /> Bajo
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {ing.currentQuantity} {ing.unit}
                    {ing.lowStockThreshold !== undefined
                      ? ` · umbral ${ing.lowStockThreshold}`
                      : ""}
                  </span>
                </div>
                <Input
                  type="number"
                  placeholder="Cant."
                  value={moveQty[ing._id] ?? ""}
                  onChange={(e) =>
                    setMoveQty((prev) => ({ ...prev, [ing._id]: e.target.value }))
                  }
                  className="h-9 w-24"
                />
                <Button variant="outline" size="sm" onClick={() => handleMove(ing._id, "purchase")}>
                  + Compra
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleMove(ing._id, "waste")}>
                  − Merma
                </Button>
                <button
                  type="button"
                  onClick={() =>
                    void deactivate({ ingredientId: ing._id }).catch((err) =>
                      toast.error(err instanceof Error ? err.message : "Error"),
                    )
                  }
                  className="text-muted-foreground hover:text-destructive"
                  aria-label="Quitar insumo"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RecipesTab({
  vendorId,
  branchId,
}: {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
}) {
  const products = useQuery(api.products.listByVendor, { vendorId, branchId });
  const ingredients = useQuery(api.inventory.listIngredients, { vendorId, branchId });
  const [productId, setProductId] = useState<Id<"products"> | "">("");
  const recipe = useQuery(
    api.inventory.getRecipe,
    productId === "" ? "skip" : { productId: productId as Id<"products"> },
  );
  const setRecipe = useMutation(api.inventory.setRecipe);

  const [lines, setLines] = useState<{ ingredientId: string; quantity: string }[]>([]);
  const [loadedFor, setLoadedFor] = useState<string>("");

  // Sincronizar el estado editable cuando cambia la receta cargada.
  if (recipe !== undefined && productId !== "" && loadedFor !== productId) {
    setLoadedFor(productId);
    setLines(
      recipe.map((l) => ({
        ingredientId: l.ingredientId,
        quantity: String(l.quantity),
      })),
    );
  }

  async function handleSave() {
    if (productId === "") return;
    try {
      await setRecipe({
        productId: productId as Id<"products">,
        lines: lines
          .filter((l) => l.ingredientId && Number(l.quantity) > 0)
          .map((l) => ({
            ingredientId: l.ingredientId as Id<"ingredients">,
            quantity: Number(l.quantity),
          })),
      });
      toast.success("Receta guardada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    }
  }

  return (
    <div className="space-y-4">
      <div className="max-w-sm">
        <label className="text-xs text-muted-foreground">Producto</label>
        <select
          value={productId}
          onChange={(e) => {
            setProductId(e.target.value as Id<"products"> | "");
            setLoadedFor("");
          }}
          className="h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
        >
          <option value="">Elegí un producto…</option>
          {(products ?? []).map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {productId !== "" && (
        <Card>
          <CardContent className="space-y-3 pt-4">
            <p className="text-sm font-medium">Insumos por unidad</p>
            {lines.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <select
                  value={line.ingredientId}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l, j) =>
                        j === i ? { ...l, ingredientId: e.target.value } : l,
                      ),
                    )
                  }
                  className="h-9 flex-1 rounded-lg border border-border bg-card px-2 text-sm"
                >
                  <option value="">Insumo…</option>
                  {(ingredients ?? []).map((ing) => (
                    <option key={ing._id} value={ing._id}>
                      {ing.name} ({ing.unit})
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  placeholder="Cant."
                  value={line.quantity}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l, j) =>
                        j === i ? { ...l, quantity: e.target.value } : l,
                      ),
                    )
                  }
                  className="h-9 w-24"
                />
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((_, j) => j !== i))}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label="Quitar línea"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setLines((prev) => [...prev, { ingredientId: "", quantity: "" }])
                }
              >
                <Plus className="size-4" /> Agregar insumo
              </Button>
              <Button size="sm" onClick={handleSave}>
                Guardar receta
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ProjectionTab({
  vendorId,
  branchId,
}: {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
}) {
  const projection = useQuery(api.inventory.sellableProjection, { vendorId, branchId });

  if (projection === undefined) {
    return (
      <div className="animate-pulse space-y-2">
        <div className="h-12 rounded-lg bg-muted" />
        <div className="h-12 rounded-lg bg-muted" />
      </div>
    );
  }

  const withRecipe = projection.filter((p) => p.projected !== null);

  return (
    <div className="space-y-2">
      {withRecipe.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Cargá recetas para ver la proyección de stock vendible.
        </p>
      ) : (
        withRecipe.map((p) => (
          <div
            key={p.productId}
            className="flex items-center justify-between rounded-lg border border-border bg-card p-3"
          >
            <div>
              <p className="font-medium">{p.productName}</p>
              {p.limiting && (
                <p className="text-xs text-muted-foreground">
                  Limita: {p.limiting}
                </p>
              )}
            </div>
            <span
              className="text-lg font-bold tabular-nums"
              style={{
                color:
                  (p.projected ?? 0) <= 0
                    ? "var(--status-cancelled)"
                    : (p.projected ?? 0) < 5
                      ? "var(--status-paid)"
                      : "var(--status-ready)",
              }}
            >
              {p.projected} u.
            </span>
          </div>
        ))
      )}
    </div>
  );
}
