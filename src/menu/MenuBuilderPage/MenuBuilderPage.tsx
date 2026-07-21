import { DndContext } from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useMenuBuilder } from "../useMenuBuilder";
import { HiddenItemsDrawer } from "../HiddenItemsDrawer";
import { Canvas } from "../Canvas";
import { MenuDragOverlay } from "../MenuDragOverlay";
import { Button, buttonVariants } from "@/shared/ui/button";
import { useNavigate, Link } from "react-router";
import { ExternalLink, Plus } from "lucide-react";
import { useDndSensors, LIVE_REGION_MESSAGES } from "./MenuBuilderPage.constants";
import { useState, useCallback, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { MenuBuilderSkeleton } from "../MenuBuilderSkeleton";

export function MenuBuilderPage() {
  const navigate = useNavigate();
  const {
    isLoading,
    vendor,
    drawerCategories,
    drawerProducts,
    canvasSections,
    paletteItems,
    drawerItems,
    canvasItems,
    handleToggleVisibility,
    handlePublishSingleProduct,
    handleMoveUp,
    handleMoveDown,
    liveMessage,
    reportSuccess,
  } = useMenuBuilder();

  const sensors = useDndSensors();

  const updateCategoryOrder = useMutation(api.categories.updateMenuOrder);
  const updateProductOrder = useMutation(api.products.updateMenuOrder);
  const moveProduct = useMutation(api.products.moveToCategory);

  const [isDragging, setIsDragging] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const stats = useMemo(() => {
    const visibleProducts = canvasSections.reduce(
      (sum, section) => sum + section.products.length,
      0,
    );
    const hiddenCount = drawerProducts.length;
    return { visibleProducts, hiddenCount, categoryCount: canvasSections.length };
  }, [canvasSections, drawerProducts]);

  useEffect(() => {
    if (stats.visibleProducts === 0 && stats.hiddenCount > 0) {
      setDrawerOpen(true);
    }
  }, [stats.visibleProducts, stats.hiddenCount]);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setIsDragging(false);
      const { active, over } = event;
      if (!over) return;

      const activeData = active.data.current as
        | {
            type: string;
            item: { name: string; id: string; categoryId?: string };
            zone: string;
          }
        | undefined;
      const overData = over.data.current as
        | { type: string; zone: string; item?: { categoryId?: string } }
        | undefined;

      if (!activeData || activeData.zone !== "canvas") return;

      const activeType = activeData.type;

      try {
        if (activeType === "category" && overData?.type === "category") {
          const categoryIds = canvasSections.map((s) => s.category._id);
          const oldIndex = categoryIds.indexOf(activeData.item.id as Id<"categories">);
          const newIndex = categoryIds.indexOf(over.id as Id<"categories">);

          if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
            const reordered = arrayMove(categoryIds, oldIndex, newIndex);
            await updateCategoryOrder({
              items: reordered.map((id, i) => ({ id, menuOrder: i })),
            });
            reportSuccess(
              LIVE_REGION_MESSAGES.categoryMoved(
                activeData.item.name,
                newIndex + 1,
              ),
            );
          }
          return;
        }

        if (activeType === "product" && overData?.type === "product") {
          const activeCatId = activeData.item.categoryId;
          const overCatId = overData?.item?.categoryId;

          if (activeCatId === overCatId) {
            const section = canvasSections.find((s) => s.category._id === activeCatId);
            if (section) {
              const productIds = section.products.map((p) => p._id);
              const oldIndex = productIds.indexOf(activeData.item.id as Id<"products">);
              const newIndex = productIds.indexOf(over.id as Id<"products">);

              if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
                const reordered = arrayMove(productIds, oldIndex, newIndex);
                await updateProductOrder({
                  items: reordered.map((id, i) => ({ id, menuOrder: i })),
                });
                reportSuccess(
                  LIVE_REGION_MESSAGES.productMoved(
                    activeData.item.name,
                    newIndex + 1,
                  ),
                );
              }
            }
          } else if (overCatId) {
            const targetSection = canvasSections.find(
              (s) => s.category._id === overCatId,
            );
            const categoryName =
              targetSection?.category.name ?? "otra categoría";
            await moveProduct({
              productId: activeData.item.id as Id<"products">,
              targetCategoryId: overCatId as Id<"categories">,
              menuOrder: targetSection?.products.length ?? 0,
              menuVisible: true,
            });
            reportSuccess(
              LIVE_REGION_MESSAGES.productMovedToCategory(
                activeData.item.name,
                categoryName,
              ),
            );
          }
        }
      } catch {
        toast.error("Error al guardar el orden. Reinténtalo.");
      }
    },
    [canvasSections, updateCategoryOrder, updateProductOrder, moveProduct, reportSuccess],
  );

  if (isLoading) {
    return <MenuBuilderSkeleton />;
  }

  if (!vendor) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No tienes un negocio registrado</h2>
        <p className="text-muted-foreground mb-4">
          Crea tu negocio en Ajustes para armar tu menú.
        </p>
        <Button onClick={() => navigate("/dashboard/settings")}>Ir a Ajustes</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 min-h-0 h-[calc(100vh-7rem)]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground text-balance">
            Menú
          </h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-prose text-pretty">
            Gestioná qué productos están publicados en la carta del cliente.
            Ordená y sacá de la carta acá; publicá pendientes desde{" "}
            <span className="font-medium text-foreground">Items ocultos</span>.
          </p>
          {stats.hiddenCount > 0 || stats.visibleProducts > 0 ? (
            <p className="mt-2 text-xs font-medium text-foreground tabular-nums">
              {stats.visibleProducts} publicado{stats.visibleProducts !== 1 ? "s" : ""}{" "}
              · {stats.categoryCount} categoría
              {stats.categoryCount !== 1 ? "s" : ""}
              {stats.hiddenCount > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  · {stats.hiddenCount} pendiente{stats.hiddenCount !== 1 ? "s" : ""}
                </span>
              )}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            id="tour-menu-add-trigger"
            variant={stats.hiddenCount > 0 ? "default" : "outline"}
            size="touch"
            onClick={() => setDrawerOpen(true)}
            aria-label={
              stats.hiddenCount > 0
                ? `Items ocultos, ${stats.hiddenCount} pendientes de publicar`
                : "Items ocultos"
            }
          >
            <Plus className="size-4" />
            Items ocultos
            {stats.hiddenCount > 0 && (
              <span className="tabular-nums">({stats.hiddenCount})</span>
            )}
          </Button>

          {vendor.slug && (
            <Link
              to={`/m/${vendor.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "touch" }))}
            >
              <ExternalLink className="size-4" />
              Ver como cliente
            </Link>
          )}
        </div>
      </div>

      {liveMessage && (
        <div aria-live="assertive" aria-atomic="true" className="sr-only" role="status">
          {liveMessage}
        </div>
      )}

      <DndContext
        sensors={sensors}
        onDragStart={() => setIsDragging(true)}
        onDragCancel={() => setIsDragging(false)}
        onDragEnd={handleDragEnd}
        accessibility={{
          announcements: {
            onDragStart({ active }) {
              const data = active.data.current as { item: { name: string } } | undefined;
              return data?.item?.name
                ? `Agarraste ${data.item.name}`
                : "Agarraste un elemento";
            },
            onDragOver({ active, over }) {
              const data = active.data.current as { item: { name: string } } | undefined;
              if (!over) {
                return `${data?.item?.name ?? "Elemento"} ya no está sobre un destino`;
              }
              return `${data?.item?.name ?? "Elemento"} se movió sobre un destino`;
            },
            onDragEnd({ active, over }) {
              const data = active.data.current as { item: { name: string } } | undefined;
              if (!over) {
                return `Soltaste ${data?.item?.name ?? "un elemento"} fuera de zona`;
              }
              return `Soltaste ${data?.item?.name ?? "un elemento"}`;
            },
            onDragCancel({ active }) {
              const data = active.data.current as { item: { name: string } } | undefined;
              return `Cancelaste arrastrar ${data?.item?.name ?? "un elemento"}`;
            },
          },
        }}
      >
        <div id="tour-menu-builder" className="flex flex-col flex-1 min-h-0">
          <Canvas
            canvasSections={canvasSections}
            canvasItems={canvasItems}
            isDragging={isDragging}
            onToggleVisibility={handleToggleVisibility}
            onMoveUp={handleMoveUp}
            onMoveDown={handleMoveDown}
            onOpenAddPanel={
              stats.hiddenCount > 0 ? () => setDrawerOpen(true) : undefined
            }
          />
        </div>

        <MenuDragOverlay paletteItems={paletteItems} canvasItems={canvasItems} />
      </DndContext>

      <HiddenItemsDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        drawerCategories={drawerCategories}
        drawerProducts={drawerProducts}
        drawerItems={drawerItems}
        paletteItems={paletteItems}
        hiddenCount={stats.hiddenCount}
        onToggleVisibility={handleToggleVisibility}
        onPublishSingleProduct={handlePublishSingleProduct}
      />
    </div>
  );
}
