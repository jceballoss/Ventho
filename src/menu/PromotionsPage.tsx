import { useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { badgeVariants } from "@/shared/ui/badge";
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
import { PromotionForm, type PromotionFormData } from "@/menu/PromotionForm";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Tag, Search, X } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import type { Id } from "../../convex/_generated/dataModel";

const PAGE_SIZE = 8;

type PromotionRow = {
  _id: Id<"promotions">;
  name: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  startsAt: number;
  endsAt?: number;
  active: boolean;
  status: "live" | "scheduled" | "expired" | "paused";
  targets: Array<{ type: "product" | "category"; id: string; name: string }>;
};

const STATUS_LABELS: Record<PromotionRow["status"], string> = {
  live: "Activa",
  scheduled: "Programada",
  expired: "Vencida",
  paused: "Pausada",
};

const STATUS_VARIANT: Record<
  PromotionRow["status"],
  "ready" | "new" | "neutral"
> = {
  live: "ready",
  scheduled: "new",
  expired: "neutral",
  paused: "neutral",
};

function formatDiscount(row: Pick<PromotionRow, "discountType" | "discountValue">): string {
  return row.discountType === "percentage"
    ? `${row.discountValue}%`
    : `$${row.discountValue.toLocaleString("es")}`;
}

function formatPeriod(row: Pick<PromotionRow, "startsAt" | "endsAt">): string {
  const start = formatDateTime(row.startsAt);
  return row.endsAt != null ? `${start} → ${formatDateTime(row.endsAt)}` : `Desde ${start} · sin fin`;
}

function targetsSummary(targets: PromotionRow["targets"]): string {
  const products = targets.filter((t) => t.type === "product").length;
  const categories = targets.filter((t) => t.type === "category").length;
  const parts: string[] = [];
  if (categories > 0) parts.push(`${categories} categoría${categories !== 1 ? "s" : ""}`);
  if (products > 0) parts.push(`${products} producto${products !== 1 ? "s" : ""}`);
  return parts.join(" · ") || "Sin objetivos";
}

export function PromotionsPage() {
  const { vendor, branch, isLoading } = useActiveBranch();

  const categories = useQuery(
    api.categories.listByVendor,
    vendor && branch
      ? { vendorId: vendor._id, branchId: branch._id }
      : "skip",
  );
  const promotions = useQuery(
    api.promotions.listByVendor,
    vendor && branch
      ? { vendorId: vendor._id, branchId: branch._id }
      : "skip",
  );

  const createPromotion = useMutation(api.promotions.create);
  const updatePromotion = useMutation(api.promotions.update);
  const removePromotion = useMutation(api.promotions.remove);
  const setActive = useMutation(api.promotions.setActive);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionRow | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(0);

  if (isLoading) {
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
        <p className="text-muted-foreground">
          Crea tu negocio en Ajustes para gestionar promociones.
        </p>
      </div>
    );
  }

  const handleCreate = async (data: PromotionFormData) => {
    await createPromotion({
      vendorId: vendor._id,
      branchId: branch._id,
      ...data,
    });
    toast.success("Promoción creada");
    setIsAddOpen(false);
  };

  const handleUpdate = async (data: PromotionFormData) => {
    if (!editing) return;
    await updatePromotion({ promotionId: editing._id, ...data });
    toast.success("Promoción actualizada");
    setEditing(null);
  };

  const handleDelete = async (promotionId: Id<"promotions">) => {
    if (!confirm("¿Eliminar esta promoción?")) return;
    try {
      await removePromotion({ promotionId });
      toast.success("Promoción eliminada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    }
  };

  const handleToggleActive = async (row: PromotionRow) => {
    try {
      await setActive({ promotionId: row._id, active: !row.active });
      toast.success(row.active ? "Promoción pausada" : "Promoción activada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al actualizar");
    }
  };

  const rows = (promotions ?? []) as PromotionRow[];
  const query = searchInput.trim().toLowerCase();
  const filtered = query
    ? rows.filter((r) => r.name.toLowerCase().includes(query))
    : rows;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const paged = filtered.slice(
    currentPage * PAGE_SIZE,
    currentPage * PAGE_SIZE + PAGE_SIZE,
  );

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Promociones</h1>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
          Descuentos por tiempo limitado sobre productos o categorías.
        </p>
      </div>

      {promotions === undefined ? (
        <div className="text-center py-8 text-muted-foreground">Cargando...</div>
      ) : rows.length === 0 ? (
        <div className="text-center py-20">
          <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-6">
            <Tag className="size-8 text-muted-foreground/60" />
          </div>
          <h3 className="text-xl font-semibold mb-3">No tienes promociones todavía</h3>
          <p className="text-muted-foreground mb-8 max-w-sm mx-auto text-base leading-relaxed">
            Crea descuentos por porcentaje o monto fijo, ligados a productos o
            categorías. Se reflejan automáticamente en el menú de tus clientes.
          </p>
          <Button size="lg" className="hover:bg-primary/90" onClick={() => setIsAddOpen(true)}>
            <Plus className="size-5 mr-2" /> Nueva promoción
          </Button>
        </div>
      ) : (
        <>
          {/* Count */}
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm text-muted-foreground">
              {rows.length} promoci{rows.length !== 1 ? "ones" : "ón"} en total
            </span>
          </div>

          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(0);
                }}
                className="pl-9 pr-9 h-11"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setPage(0);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <Button
              size="sm"
              className="h-11 px-4 hover:bg-primary/90"
              onClick={() => setIsAddOpen(true)}
            >
              <Plus className="size-4 mr-2" /> Nueva promoción
            </Button>
          </div>

          {/* Table */}
          <div className="rounded-xl border shadow-rest overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                  <TableHead className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Promoción</TableHead>
                  <TableHead className="w-24 text-xs font-medium uppercase tracking-wide text-muted-foreground">Descuento</TableHead>
                  <TableHead className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Vigencia</TableHead>
                  <TableHead className="w-28 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">Estado</TableHead>
                  <TableHead className="w-24 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((row) => (
                  <TableRow key={row._id} className="h-16 hover:shadow-lift transition-shadow duration-150">
                    <TableCell className="py-2">
                      <div className="font-semibold text-sm">{row.name}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {targetsSummary(row.targets)}
                      </div>
                    </TableCell>
                    <TableCell className="py-2">
                      <span className="font-semibold text-sm tabular-nums">
                        {formatDiscount(row)}
                      </span>
                    </TableCell>
                    <TableCell className="py-2">
                      <span className="text-xs text-muted-foreground">
                        {formatPeriod(row)}
                      </span>
                    </TableCell>
                    <TableCell className="py-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(row)}
                        title={row.active ? "Pausar" : "Activar"}
                        className={cn(
                          badgeVariants({ variant: STATUS_VARIANT[row.status] }),
                          "cursor-pointer transition-opacity hover:opacity-80",
                        )}
                      >
                        {STATUS_LABELS[row.status]}
                      </button>
                    </TableCell>
                    <TableCell className="py-2 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-11"
                          onClick={() => setEditing(row)}
                          aria-label="Editar promoción"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-11"
                          onClick={() => handleDelete(row._id)}
                          aria-label="Eliminar promoción"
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

          {/* No search results */}
          {filtered.length === 0 && (
            <p className="text-center py-8 text-muted-foreground text-sm">
              No se encontraron promociones para "
              <span className="font-medium text-foreground">{searchInput}</span>"
            </p>
          )}

          {/* Pagination */}
          {filtered.length > 0 && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mt-6 gap-3 sm:gap-0">
              <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                Página {currentPage + 1} de {pageCount}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 px-4"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={currentPage === 0}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 px-4"
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                  disabled={currentPage >= pageCount - 1}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nueva promoción</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto max-h-[75vh] -mx-4 px-4">
            <PromotionForm
              key={`add-${isAddOpen}`}
              vendorId={vendor._id}
              branchId={branch._id}
              categories={categories ?? []}
              onSubmit={handleCreate}
              onCancel={() => setIsAddOpen(false)}
              submitLabel="Crear promoción"
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar promoción</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto max-h-[75vh] -mx-4 px-4">
            {editing && (
              <PromotionForm
                key={`edit-${editing._id}`}
                vendorId={vendor._id}
                branchId={branch._id}
                categories={categories ?? []}
                promotion={{
                  _id: editing._id,
                  name: editing.name,
                  discountType: editing.discountType,
                  discountValue: editing.discountValue,
                  startsAt: editing.startsAt,
                  endsAt: editing.endsAt,
                  active: editing.active,
                  productIds: editing.targets
                    .filter((t) => t.type === "product")
                    .map((t) => t.id as Id<"products">),
                  categoryIds: editing.targets
                    .filter((t) => t.type === "category")
                    .map((t) => t.id as Id<"categories">),
                }}
                onSubmit={handleUpdate}
                onCancel={() => setEditing(null)}
                submitLabel="Guardar cambios"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
