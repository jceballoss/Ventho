import {
  KeyboardSensor as KeyboardSensorClass,
  PointerSensor as PointerSensorClass,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

export const ARIA_LABELS = {
  dragHandleCategory: (name: string) => `Arrastrar categoría ${name}`,
  dragHandleProduct: (name: string) => `Arrastrar producto ${name}`,
  reorderCategory: (name: string) => `Reordenar categoría ${name}`,
  reorderProduct: (name: string) => `Reordenar producto ${name}`,
  showOnMenu: "Publicar en carta",
  hideFromMenu: "Sacar de la carta",
  moveUp: "Subir",
  moveDown: "Bajar",
  moveToCategory: "Mover a otra categoría",
  canvasRegion: "Carta publicada — orden y visibilidad",
  hiddenItemsPanel: "Items ocultos",
  searchPlaceholder: "Buscar en items ocultos...",
};

export const LIVE_REGION_MESSAGES = {
  categoryMoved: (name: string, position: number) =>
    `Categoría ${name} movida a posición ${position}`,
  productMoved: (name: string, position: number) =>
    `Producto ${name} movido a posición ${position}`,
  productMovedToCategory: (name: string, category: string) =>
    `Producto ${name} movido a categoría ${category}`,
  itemAddedToMenu: (name: string) => `${name} publicado en la carta`,
  itemRemovedFromMenu: (name: string) => `${name} sacado de la carta`,
};

export const IDLE_TRANSITION = "transition-all duration-200 ease-out";
export const DRAG_OVERLAY_TRANSITION = "transition-transform duration-200 ease-out";

export function useDndSensors() {
  return useSensors(
    useSensor(PointerSensorClass, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensorClass, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
}
