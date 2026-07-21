import { DragOverlay, useDndContext } from "@dnd-kit/core";
import type { MenuBuilderItem } from "./MenuBuilderPage/MenuBuilderPage.types";
import { DRAG_OVERLAY_TRANSITION } from "./MenuBuilderPage/MenuBuilderPage.constants";

interface MenuDragOverlayProps {
  paletteItems: MenuBuilderItem[];
  canvasItems: MenuBuilderItem[];
}

export function MenuDragOverlay({ paletteItems, canvasItems }: MenuDragOverlayProps) {
  const { active } = useDndContext();

  if (!active) return null;

  const allItems = [...paletteItems, ...canvasItems];
  const draggedItem = allItems.find((i) => i.id === active.id);

  if (!draggedItem) return null;

  return (
    <DragOverlay dropAnimation={null}>
      <div
        className={`bg-card border border-border rounded-lg shadow-xl scale-105 px-4 py-3 ${DRAG_OVERLAY_TRANSITION}`}
      >
        <div className="font-medium text-sm truncate max-w-[200px]">
          {draggedItem.name}
        </div>
        <div className="text-xs text-muted-foreground">
          {draggedItem.type === "category"
            ? "Categoría"
              : draggedItem.price != null
              ? `$ ${draggedItem.price.toLocaleString("es")}`
              : "Producto"}
        </div>
      </div>
    </DragOverlay>
  );
}
