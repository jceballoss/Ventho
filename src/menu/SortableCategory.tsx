import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { MenuBuilderItem } from "./MenuBuilderPage/MenuBuilderPage.types";
import { ARIA_LABELS, IDLE_TRANSITION } from "./MenuBuilderPage/MenuBuilderPage.constants";
import { MenuBuilderReorderButton } from "./MenuBuilderReorderButton";
import { MenuBuilderHideButton } from "./MenuBuilderHideButton";

interface SortableCategoryProps {
  item: MenuBuilderItem;
  productCount: number;
  defaultOpen?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleVisibility: (item: MenuBuilderItem) => void;
  onMoveUp: (item: MenuBuilderItem) => void;
  onMoveDown: (item: MenuBuilderItem) => void;
  children?: React.ReactNode;
}

export function SortableCategory({
  item,
  productCount,
  defaultOpen = false,
  canMoveUp,
  canMoveDown,
  onToggleVisibility,
  onMoveUp,
  onMoveDown,
  children,
}: SortableCategoryProps) {
  const [open, setOpen] = useState(defaultOpen);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    over,
  } = useSortable({
    id: item.id,
    data: {
      type: "category",
      item,
      zone: "canvas",
    } satisfies { type: "category"; item: MenuBuilderItem; zone: string },
  });

  const isOver = over?.id === item.id;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition ?? IDLE_TRANSITION,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-[12px] border bg-card shadow-rest transition-all duration-150 motion-reduce:transition-none ${
        isDragging ? "shadow-lift" : ""
      } ${isOver ? "border-primary/50" : "border-border"}`}
    >
      <div
        className={`min-h-[52px] flex items-center gap-0.5 px-1 ${
          open ? "border-b border-border bg-secondary/40" : ""
        }`}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={ARIA_LABELS.dragHandleCategory(item.name)}
          className="size-11 shrink-0 inline-flex items-center justify-center rounded-md text-muted-foreground cursor-grab active:cursor-grabbing transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none"
        >
          <GripVertical className="size-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Colapsar categoría" : "Expandir categoría"}
          className="flex-1 min-w-0 flex items-center gap-2 h-11 text-left"
        >
          <ChevronRight
            className={`size-[18px] shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
          />
          <span className="text-sm font-semibold text-foreground truncate">
            {item.name}
          </span>
          <span
            className="ml-auto inline-flex items-center min-h-6 rounded-full border border-border bg-card px-2 text-xs font-medium text-muted-foreground tabular-nums shrink-0"
            aria-label={`${productCount} producto${productCount !== 1 ? "s" : ""}`}
          >
            <span className="hidden xl:inline">
              {productCount} producto{productCount !== 1 ? "s" : ""}
            </span>
            <span className="xl:hidden">{productCount}</span>
          </span>
        </button>

        <div className="hidden md:flex items-center shrink-0">
          <MenuBuilderReorderButton
            direction="up"
            label={`${ARIA_LABELS.moveUp} ${item.name}`}
            disabled={!canMoveUp}
            onClick={() => onMoveUp(item)}
          />
          <MenuBuilderReorderButton
            direction="down"
            label={`${ARIA_LABELS.moveDown} ${item.name}`}
            disabled={!canMoveDown}
            onClick={() => onMoveDown(item)}
          />
        </div>

        <MenuBuilderHideButton
          label={`${ARIA_LABELS.hideFromMenu} ${item.name}`}
          onClick={() => onToggleVisibility(item)}
        />
      </div>

      {open && children && (
        <div className="overflow-hidden rounded-b-[12px] p-2">{children}</div>
      )}
    </div>
  );
}
