import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { useMemo } from "react";
import { Link } from "react-router";
import { Plus } from "lucide-react";
import type { MenuBuilderItem, CategorySection } from "./MenuBuilderPage/MenuBuilderPage.types";
import { ARIA_LABELS } from "./MenuBuilderPage/MenuBuilderPage.constants";
import { SortableCategory } from "./SortableCategory";
import { SortableProduct } from "./SortableProduct";
import { buttonVariants } from "@/shared/ui/button";
import { cn } from "@/lib/utils";

interface CanvasProps {
  canvasSections: CategorySection[];
  canvasItems: MenuBuilderItem[];
  isDragging: boolean;
  onToggleVisibility: (item: MenuBuilderItem) => void;
  onMoveUp: (item: MenuBuilderItem) => void;
  onMoveDown: (item: MenuBuilderItem) => void;
  onOpenAddPanel?: () => void;
}

export function Canvas({
  canvasSections,
  canvasItems,
  isDragging,
  onToggleVisibility,
  onMoveUp,
  onMoveDown,
  onOpenAddPanel,
}: CanvasProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: "canvas-zone",
    data: { zone: "canvas" },
  });

  const categoryIds = useMemo(
    () => canvasSections.map((s) => s.category._id),
    [canvasSections],
  );

  const hasItems = canvasSections.length > 0;

  return (
    <section
      ref={setNodeRef}
      aria-label={ARIA_LABELS.canvasRegion}
      className={`flex flex-col flex-1 min-h-0 rounded-[14px] border bg-card shadow-rest transition-colors duration-150 motion-reduce:transition-none ${
        isOver ? "border-primary bg-primary/5" : "border-border"
      }`}
    >
      <header
        className={`shrink-0 px-4 pt-4 pb-3 border-b transition-colors duration-150 ${
          isOver ? "border-primary/30 bg-primary/5" : "border-border"
        }`}
      >
        <h2 className="text-lg font-semibold text-foreground">Carta publicada</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Productos visibles para clientes en QR y enlace. Ordená con flechas o
          arrastrando; <span className="font-medium text-foreground">Sacar de la carta</span>{" "}
          los oculta sin borrar del catálogo.
        </p>
      </header>

      {!hasItems ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
          <h3 className="text-base font-semibold text-foreground mb-1">
            Tu carta está vacía
          </h3>
          <p className="text-sm text-muted-foreground max-w-sm mb-1">
            Flujo: Stock → Items ocultos → Carta publicada.
          </p>
          <p className="text-sm text-muted-foreground max-w-sm mb-4">
            {onOpenAddPanel ? (
              <>
                Publicá pendientes desde{" "}
                <button
                  type="button"
                  onClick={onOpenAddPanel}
                  className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                >
                  Items ocultos
                </button>
                , o creá nuevos en Stock.
              </>
            ) : (
              <>Creá productos en Stock y publicá acá desde Items ocultos.</>
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onOpenAddPanel && (
              <button
                type="button"
                onClick={onOpenAddPanel}
                className={cn(buttonVariants({ size: "touch" }))}
              >
                <Plus className="size-4" />
                Items ocultos
              </button>
            )}
            <Link
              to="/dashboard/stock"
              className={cn(buttonVariants({ variant: "outline", size: "touch" }))}
            >
              Ir a Stock
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto p-3 flex flex-col gap-3">
          <SortableContext items={categoryIds} strategy={verticalListSortingStrategy}>
            {canvasSections.map((section, sectionIndex) => {
              const catItem = canvasItems.find(
                (i) => i.id === section.category._id && i.type === "category",
              );
              const productIds = section.products.map((p) => p._id);

              if (!catItem) return null;

              return (
                <SortableCategory
                  key={section.category._id}
                  item={catItem}
                  productCount={section.products.length}
                  defaultOpen={
                    canvasSections.length <= 2 || sectionIndex === 0
                  }
                  canMoveUp={sectionIndex > 0}
                  canMoveDown={sectionIndex < canvasSections.length - 1}
                  onToggleVisibility={onToggleVisibility}
                  onMoveUp={onMoveUp}
                  onMoveDown={onMoveDown}
                >
                  {section.products.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3 text-center">
                      Sin productos en esta categoría
                    </p>
                  ) : (
                    <SortableContext
                      items={productIds}
                      strategy={verticalListSortingStrategy}
                    >
                      <ul className="flex flex-col gap-1.5 list-none">
                        {section.products.map((prod, productIndex) => {
                          const prodItem = canvasItems.find(
                            (i) => i.id === prod._id && i.type === "product",
                          );
                          if (!prodItem) return null;
                          return (
                            <SortableProduct
                              key={prod._id}
                              item={prodItem}
                              canMoveUp={productIndex > 0}
                              canMoveDown={
                                productIndex < section.products.length - 1
                              }
                              onToggleVisibility={onToggleVisibility}
                              onMoveUp={onMoveUp}
                              onMoveDown={onMoveDown}
                            />
                          );
                        })}
                      </ul>
                    </SortableContext>
                  )}
                </SortableCategory>
              );
            })}
          </SortableContext>

          {isDragging && (
            <div
              className={`min-h-11 rounded-[10px] border border-dashed flex items-center justify-center px-3 text-xs text-center transition-colors duration-150 ${
                isOver
                  ? "border-primary/50 bg-primary/5 text-foreground"
                  : "border-border bg-secondary/30 text-muted-foreground"
              }`}
            >
              Soltá para reordenar dentro de la carta.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
