import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Switch } from "@/shared/ui/switch";
import { ProductForm, type ProductFormData } from "@/menu/ProductForm";
import { CategoryForm } from "@/menu/CategoryForm";
import { useLocalOnboardingControls } from "@/onboarding/tour/steps";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Download,
  ImageIcon,
  Package,
  X,
} from "lucide-react";
import type { Id, Doc } from "../../convex/_generated/dataModel";

const PAGE_SIZE = 10;

export function StockPage() {
  const { vendor, branch, isLoading } = useActiveBranch();

  const categories = useQuery(
    api.categories.listByVendor,
    vendor && branch
      ? { vendorId: vendor._id, branchId: branch._id }
      : "skip",
  );

  // Onboarding tour drives the active tab so highlighted elements are visible.
  const { stepKey, goToStep } = useLocalOnboardingControls();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"products" | "categories">("products");

  useEffect(() => {
    let nextTab: "products" | "categories" | null = null;
    if (
      stepKey === "stock-categories-tab" ||
      stepKey === "add-category" ||
      stepKey === "create-category"
    ) {
      nextTab = "categories";
    } else if (stepKey === "add-product" || stepKey === "create-product") {
      nextTab = "products";
    }
    if (!nextTab) return;
    setTab(nextTab);
    // Nudge NextStep to re-measure once the (now-visible) panel has painted.
    const timers = [120, 280, 500].map((ms) =>
      window.setTimeout(() => window.dispatchEvent(new Event("resize")), ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [stepKey]);

  if (isLoading || categories === undefined) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!vendor || !branch) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No tienes un negocio registrado</h2>
        <p className="text-muted-foreground mb-4">
          Crea tu negocio en Ajustes para gestionar el inventario.
        </p>
        <Button onClick={() => { }}>Ir a Ajustes</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Stock</h1>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
          Tu catálogo de productos y categorías. Aquí cargas todo; lo que muestras
          al cliente se arma en Menú.
        </p>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "products" | "categories")}>
        <TabsList className="h-11! gap-1 p-1">
          <TabsTrigger value="products" className="min-w-[132px] px-4 text-sm font-semibold">Productos</TabsTrigger>
          <TabsTrigger id="tour-categories-tab" value="categories" className="min-w-[132px] px-4 text-sm font-semibold">Categorías</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="mt-4">
          <ProductsTab
            vendorId={vendor._id}
            branchId={branch._id}
            categories={categories ?? []}
            forceAddOpen={stepKey === "create-product"}
            onAddClick={() => {
              if (stepKey === "add-product") goToStep("create-product");
            }}
            onCreated={() => {
              if (stepKey === "create-product") {
                goToStep("menu");
                navigate("/dashboard/menu");
              }
            }}
          />
        </TabsContent>

        <TabsContent value="categories" className="mt-4">
          <CategoriesTab
            vendorId={vendor._id}
            branchId={branch._id}
            categories={categories ?? []}
            forceAddOpen={stepKey === "create-category"}
            onAddClick={() => {
              if (stepKey === "add-category") goToStep("create-category");
            }}
            onCreated={() => {
              if (stepKey === "create-category") goToStep("add-product");
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ─── Products Tab ──────────────────────────────────────────────────────────

function ProductsTab({
  vendorId,
  branchId,
  categories,
  forceAddOpen,
  onAddClick,
  onCreated,
}: {
  vendorId: Id<"vendors">;
  branchId: Id<"branches">;
  categories: Doc<"categories">[];
  forceAddOpen?: boolean;
  onAddClick?: () => void;
  onCreated?: () => void;
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pageCursor, setPageCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<string[]>([]);

  const [isAddOpen, setIsAddOpen] = useState(false);

  // Let the onboarding tour open the "new product" dialog so it can be
  // highlighted. See CategoriesTab for why we dispatch resize events.
  useEffect(() => {
    if (!forceAddOpen) {
      setIsAddOpen(false);
      return;
    }
    setIsAddOpen(true);
    const timers = [120, 280, 500].map((ms) =>
      window.setTimeout(() => window.dispatchEvent(new Event("resize")), ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [forceAddOpen]);
  const [addDialogKey, setAddDialogKey] = useState(0);
  const [editingProduct, setEditingProduct] = useState<Doc<"products"> | null>(null);

  const createProduct = useMutation(api.products.create);
  const updateProduct = useMutation(api.products.update);
  const removeProduct = useMutation(api.products.remove);
  const toggleAvailability = useMutation(api.products.toggleAvailability);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Reset pagination when search changes
  useEffect(() => {
    setPageCursor(null);
    setCursorStack([]);
  }, [debouncedSearch]);

  const result = useQuery(
    api.products.searchByVendor,
    vendorId
      ? {
        vendorId,
        branchId,
        searchQuery: debouncedSearch || undefined,
        paginationOpts: {
          numItems: PAGE_SIZE,
          cursor: pageCursor,
        },
      }
      : "skip",
  );

  const products = result?.page ?? [];
  const isDone = result?.isDone ?? true;
  const continueCursor = result?.continueCursor ?? null;

  const handleNextPage = useCallback(() => {
    if (isDone || !continueCursor) return;
    setCursorStack((prev) => [...prev, pageCursor!]);
    setPageCursor(continueCursor);
  }, [isDone, continueCursor, pageCursor]);

  const handlePrevPage = useCallback(() => {
    if (cursorStack.length === 0) return;
    setCursorStack((prev) => {
      const newStack = [...prev];
      const prevCursor = newStack.pop() ?? null;
      setPageCursor(prevCursor);
      return newStack;
    });
  }, [cursorStack]);

  // ── Mutations ──

  const handleCreate = async (data: ProductFormData) => {
    await createProduct({
      vendorId,
      branchId,
      categoryId: data.categoryId,
      name: data.name,
      price: data.price,
      description: data.description,
      available: data.available,
      stockEnabled: data.stockEnabled,
      currentStock: data.currentStock,
      preparationTimeMinutes: data.preparationTimeMinutes,
      imageStorageId: data.imageStorageId,
      sortOrder: products.length,
      optionGroups: data.optionGroups,
    });
    toast.success("Producto creado");
    setIsAddOpen(false);
    onCreated?.();
  };

  const handleUpdate = async (data: ProductFormData) => {
    if (!editingProduct) return;
    await updateProduct({
      productId: editingProduct._id,
      name: data.name,
      categoryId: data.categoryId,
      price: data.price,
      description: data.description,
      available: data.available,
      stockEnabled: data.stockEnabled,
      currentStock: data.currentStock,
      preparationTimeMinutes: data.preparationTimeMinutes,
      imageStorageId: data.imageStorageId,
      optionGroups: data.optionGroups,
    });
    toast.success("Producto actualizado");
    setEditingProduct(null);
  };

  const handleDelete = async (productId: Id<"products">) => {
    if (!confirm("¿Eliminar este producto?")) return;
    try {
      await removeProduct({ productId });
      toast.success("Producto eliminado");
    } catch (err: any) {
      toast.error(err.message ?? "Error al eliminar");
    }
  };

  const handleToggle = async (productId: Id<"products">, currentAvailable: boolean) => {
    try {
      await toggleAvailability({ productId, available: !currentAvailable });
      toast.success(currentAvailable ? "Producto desactivado" : "Producto activado");
    } catch (err: any) {
      toast.error(err.message ?? "Error al actualizar");
    }
  };

  // ── CSV Export ──

  const handleExportCSV = () => {
    const categoryMap = new Map(categories.map((c) => [c._id, c.name]));
    const headers = ["Nombre", "Categoría", "Precio", "Disponible", "Stock", "Creado"];
    const rows = products.map((p) => [
      p.name,
      categoryMap.get(p.categoryId) ?? "",
      p.price.toString(),
      p.available ? "Sí" : "No",
      p.stockEnabled && p.currentStock != null ? p.currentStock.toString() : "-",
      new Date(p._creationTime).toLocaleDateString("es-CL"),
    ]);

    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "productos.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exportado");
  };

  // ── Loading ──

  if (result === undefined) {
    return <div className="text-center py-8 text-muted-foreground">Cargando productos...</div>;
  }

  // ── Empty state ──

  if (products.length === 0 && !debouncedSearch) {
    return (
      <>
        <div className="text-center py-20">
          <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-6">
            <Package className="size-8 text-muted-foreground/60" />
          </div>
          <h3 className="text-xl font-semibold mb-3">No tienes productos todavía</h3>
          <p className="text-muted-foreground mb-8 max-w-sm mx-auto text-base leading-relaxed">
            Agrega tus productos para empezar a recibir pedidos. Desde aquí puedes gestionar stock y disponibilidad.
          </p>
          <Button
            id="tour-add-product"
            size="lg"
            className="hover:bg-primary/90"
            onClick={() => {
              setAddDialogKey((k) => k + 1);
              setIsAddOpen(true);
              onAddClick?.();
            }}
          >
            <Plus className="size-5 mr-2" /> Agregar producto
          </Button>
        </div>

        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen} modal={!forceAddOpen}>
          <DialogContent id="tour-product-dialog" className="sm:max-w-[620px]">
            <DialogHeader>
              <DialogTitle>Nuevo producto</DialogTitle>
            </DialogHeader>
            <div className="overflow-y-auto max-h-[70vh] -mx-4 px-4">
              <ProductForm
                key={`add-${addDialogKey}`}
                vendorId={vendorId}
                categories={categories}
                onSubmit={handleCreate}
                onCancel={() => setIsAddOpen(false)}
                submitLabel="Crear producto"
              />
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  const categoryMap = new Map(categories.map((c) => [c._id, c.name]));

  return (
    <div>
      {/* Product count */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-muted-foreground">
          {products.length} producto{products.length !== 1 ? "s" : ""} en total
        </span>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9 pr-9 h-11"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Limpiar búsqueda"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="h-11 px-4" onClick={handleExportCSV}>
            <Download className="size-4 mr-2" /> Exportar
          </Button>
          <Button
            id="tour-add-product"
            size="sm"
            className="h-11 px-4 hover:bg-primary/90"
            onClick={() => {
              setAddDialogKey((k) => k + 1);
              setIsAddOpen(true);
              onAddClick?.();
            }}
          >
            <Plus className="size-4 mr-2" /> Agregar
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border shadow-rest overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50 hover:bg-secondary/50">
              <TableHead className="w-14" />
              <TableHead className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Producto</TableHead>
              <TableHead className="w-24 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">Activo</TableHead>
              <TableHead className="w-28 text-xs font-medium uppercase tracking-wide text-muted-foreground">Precio</TableHead>
              <TableHead className="w-24 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product: any) => (
              <TableRow key={product._id} className="h-16 group hover:shadow-lift transition-shadow duration-150">
                {/* Image */}
                <TableCell className="py-2 whitespace-nowrap">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      loading="lazy"
                      className="size-10 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="size-10 rounded-lg bg-muted flex items-center justify-center">
                      <ImageIcon className="size-5 text-muted-foreground" />
                    </div>
                  )}
                </TableCell>

                {/* Name + category */}
                <TableCell className="py-2">
                  <div className="font-semibold text-sm">{product.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {categoryMap.get(product.categoryId) ?? "Sin categoría"}
                  </div>
                </TableCell>

                {/* Active toggle */}
                <TableCell className="py-2 text-center">
                  <div className="inline-flex items-center gap-2">
                    <Switch
                      checked={product.available}
                      onCheckedChange={() => handleToggle(product._id, product.available)}
                      aria-label={product.available ? "Desactivar producto" : "Activar producto"}
                    />
                    <span className={`text-xs font-medium ${product.available ? "text-primary" : "text-muted-foreground"}`}>
                      {product.available ? "Sí" : "No"}
                    </span>
                  </div>
                </TableCell>

                {/* Price */}
                <TableCell className="py-2 whitespace-nowrap">
                  <span className="font-semibold text-base text-foreground tabular-nums">
                    ${product.price.toLocaleString("es")}
                  </span>
                </TableCell>

                {/* Actions */}
                <TableCell className="py-2 text-right whitespace-nowrap">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11"
                      onClick={() => setEditingProduct(product)}
                      aria-label="Editar producto"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11"
                      onClick={() => handleDelete(product._id)}
                      aria-label="Eliminar producto"
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Empty search results */}
      {products.length === 0 && debouncedSearch && (
        <p className="text-center py-8 text-muted-foreground text-sm">
          No se encontraron productos para "<span className="font-medium text-foreground">{debouncedSearch}</span>"
        </p>
      )}

      {/* Pagination */}
      {products.length > 0 && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mt-6 gap-3 sm:gap-0">
          <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Página {cursorStack.length + 1}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-11 px-4"
              onClick={handlePrevPage}
              disabled={cursorStack.length === 0}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-11 px-4"
              onClick={handleNextPage}
              disabled={isDone}
            >
              Siguiente
            </Button>
          </div>
        </div>
      )}

      {/* Add product dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen} modal={!forceAddOpen}>
        <DialogContent id="tour-product-dialog" className="sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>Nuevo producto</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto max-h-[70vh] -mx-4 px-4">
            <ProductForm
              key={`add-${addDialogKey}`}
              vendorId={vendorId}
              categories={categories}
              onSubmit={handleCreate}
              onCancel={() => setIsAddOpen(false)}
              submitLabel="Crear producto"
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit product dialog */}
      <Dialog
        open={editingProduct !== null}
        onOpenChange={(open) => {
          if (!open) setEditingProduct(null);
        }}
      >
        <DialogContent className="sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>Editar producto</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto max-h-[70vh] -mx-4 px-4">
            {editingProduct && (
              <ProductForm
                key={`edit-${editingProduct._id}`}
                vendorId={vendorId}
                categories={categories}
                initialProduct={editingProduct}
                onSubmit={handleUpdate}
                onCancel={() => setEditingProduct(null)}
                submitLabel="Guardar cambios"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Categories Tab ────────────────────────────────────────────────────────

function CategoriesTab({
  vendorId,
  branchId,
  categories: initialCategories,
  forceAddOpen,
  onAddClick,
  onCreated,
}: {
  vendorId: Id<"vendors">;
  branchId: Id<"branches">;
  categories: Doc<"categories">[];
  forceAddOpen?: boolean;
  onAddClick?: () => void;
  onCreated?: () => void;
}) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Doc<"categories"> | null>(null);

  // Let the onboarding tour open the "new category" dialog so it can be
  // highlighted. NextStep measures same-page step targets synchronously and
  // won't wait for the dialog portal to mount, so we nudge it to re-measure
  // (via the resize listener it already has) once the modal paints.
  useEffect(() => {
    if (!forceAddOpen) {
      setIsAddOpen(false);
      return;
    }
    setIsAddOpen(true);
    const timers = [120, 280, 500].map((ms) =>
      window.setTimeout(() => window.dispatchEvent(new Event("resize")), ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [forceAddOpen]);

  const createCategory = useMutation(api.categories.create);
  const updateCategory = useMutation(api.categories.update);
  const removeCategory = useMutation(api.categories.remove);

  const handleCreate = async (name: string) => {
    await createCategory({
      vendorId,
      branchId,
      name,
      sortOrder: initialCategories.length,
    });
    toast.success("Categoría creada");
    setIsAddOpen(false);
    onCreated?.();
  };

  const handleUpdate = async (name: string) => {
    if (!editingCategory) return;
    await updateCategory({ categoryId: editingCategory._id, name });
    toast.success("Categoría actualizada");
    setEditingCategory(null);
  };

  const handleDelete = async (categoryId: Id<"categories">) => {
    if (!confirm("¿Eliminar esta categoría? Los productos asociados no se eliminarán.")) return;
    try {
      await removeCategory({ categoryId });
      toast.success("Categoría eliminada");
    } catch (err: any) {
      toast.error(err.message ?? "Error al eliminar");
    }
  };

  const handleToggleActive = async (
    categoryId: Id<"categories">,
    currentActive: boolean,
  ) => {
    try {
      await updateCategory({ categoryId, active: !currentActive });
      toast.success(currentActive ? "Categoría desactivada" : "Categoría activada");
    } catch (err: any) {
      toast.error(err.message ?? "Error al actualizar");
    }
  };

  const sorted = [...initialCategories].sort((a, b) => a.sortOrder - b.sortOrder);

  if (sorted.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-6">
          <Package className="size-8 text-muted-foreground/60" />
        </div>
        <h3 className="text-xl font-semibold mb-3">No tienes categorías todavía</h3>
        <p className="text-muted-foreground mb-8 max-w-sm mx-auto text-base leading-relaxed">
          Crea categorías para organizar tus productos. Facilita la navegación del menú para tus clientes.
        </p>
        <Button
          id="tour-add-category"
          size="lg"
          className="hover:bg-primary/90"
          onClick={() => {
            setIsAddOpen(true);
            onAddClick?.();
          }}
        >
          <Plus className="size-5 mr-2" /> Agregar categoría
        </Button>

        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen} modal={!forceAddOpen}>
          <DialogContent id="tour-category-dialog" className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Nueva categoría</DialogTitle>
            </DialogHeader>
            <CategoryForm
              onSubmit={handleCreate}
              onCancel={() => setIsAddOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div>
      {/* Category count */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-muted-foreground">
          {sorted.length} categoría{sorted.length !== 1 ? "s" : ""} en total
        </span>
      </div>

      {/* Toolbar */}
      <div className="flex justify-end mb-6">
        <Button
          id="tour-add-category"
          size="sm"
          className="h-11 px-4 hover:bg-primary/90"
          onClick={() => {
            setIsAddOpen(true);
            onAddClick?.();
          }}
        >
          <Plus className="size-4 mr-2" /> Agregar
        </Button>
      </div>

      <div className="rounded-xl border shadow-rest overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50 hover:bg-secondary/50">
              <TableHead className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nombre</TableHead>
              <TableHead className="w-24 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">Activa</TableHead>
              <TableHead className="w-24 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((cat) => (
              <TableRow key={cat._id} className="h-16 group hover:shadow-lift transition-shadow duration-150">
                <TableCell className="py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{cat.name}</span>
                    {!cat.active && (
                      <span className="text-xs font-medium bg-muted text-muted-foreground rounded-full px-2 py-0.5">
                        Inactiva
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="py-2 text-center">
                  <div className="inline-flex items-center gap-2">
                    <Switch
                      checked={cat.active}
                      onCheckedChange={() => handleToggleActive(cat._id, cat.active)}
                      aria-label={cat.active ? "Desactivar categoría" : "Activar categoría"}
                    />
                    <span className={`text-xs font-medium ${cat.active ? "text-primary" : "text-muted-foreground"}`}>
                      {cat.active ? "Sí" : "No"}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="py-2 text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11"
                      onClick={() => setEditingCategory(cat)}
                      aria-label="Editar categoría"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11"
                      onClick={() => handleDelete(cat._id)}
                      aria-label="Eliminar categoría"
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Add category dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen} modal={!forceAddOpen}>
        <DialogContent id="tour-category-dialog" className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Nueva categoría</DialogTitle>
          </DialogHeader>
          <CategoryForm
            key={`add-cat-${isAddOpen}`}
            onSubmit={handleCreate}
            onCancel={() => setIsAddOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Edit category dialog */}
      <Dialog
        open={editingCategory !== null}
        onOpenChange={(open) => {
          if (!open) setEditingCategory(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar categoría</DialogTitle>
          </DialogHeader>
          {editingCategory && (
            <CategoryForm
              key={`edit-cat-${editingCategory._id}`}
              initialName={editingCategory.name}
              submitLabel="Guardar cambios"
              onSubmit={handleUpdate}
              onCancel={() => setEditingCategory(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
