import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImageIcon } from "lucide-react";
import type { MenuBuilderItem } from "./MenuBuilderPage/MenuBuilderPage.types";
import { ARIA_LABELS, IDLE_TRANSITION } from "./MenuBuilderPage/MenuBuilderPage.constants";
import { MenuBuilderReorderButton } from "./MenuBuilderReorderButton";
import { MenuBuilderHideButton } from "./MenuBuilderHideButton";
import { formatMenuPrice } from "./menuFormat";

interface SortableProductProps {
  item: MenuBuilderItem;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleVisibility: (item: MenuBuilderItem) => void;
  onMoveUp: (item: MenuBuilderItem) => void;
  onMoveDown: (item: MenuBuilderItem) => void;
}

export function SortableProduct({
  item,
  canMoveUp,
  canMoveDown,
  onToggleVisibility,
  onMoveUp,
  onMoveDown,
}: SortableProductProps) {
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
      type: "product",
      item,
      zone: "canvas",
    } satisfies { type: "product"; item: MenuBuilderItem; zone: string },
  });

  const isOver = over?.id === item.id;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition ?? IDLE_TRANSITION,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-1 min-h-[60px] rounded-[10px] border bg-card px-1.5 transition-all duration-150 motion-reduce:transition-none hover:shadow-rest ${
        isDragging ? "shadow-lift" : "border-border"
      } ${isOver ? "border-primary/50 bg-primary/5" : "border-border"}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={ARIA_LABELS.dragHandleProduct(item.name)}
        className="size-11 shrink-0 inline-flex items-center justify-center rounded-md text-muted-foreground cursor-grab active:cursor-grabbing transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none"
      >
        <GripVertical className="size-[18px]" />
      </button>

      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          className="size-11 shrink-0 rounded-md object-cover border border-border"
        />
      ) : (
        <div className="size-11 shrink-0 rounded-md border border-border bg-muted flex items-center justify-center text-muted-foreground">
          <ImageIcon className="size-[18px]" />
        </div>
      )}

      <div className="flex-1 min-w-0 px-1">
        <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
        {item.price != null && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatMenuPrice(item.price)}
          </p>
        )}
      </div>

      <div className="flex items-center shrink-0">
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

        <MenuBuilderHideButton
          label={`${ARIA_LABELS.hideFromMenu} ${item.name}`}
          onClick={() => onToggleVisibility(item)}
        />
      </div>
    </li>
  );
}
