import { memo } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ListPlus, Minus, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/shared/ui/switch";
import { cn } from "@/lib/utils";

export type OptionDraft = {
  key: string;
  name: string;
  priceDelta: number;
  available: boolean;
};

export type OptionGroupDraft = {
  key: string;
  name: string;
  selectionType: "single" | "multi";
  required: boolean;
  minSelect?: number;
  maxSelect?: number;
  options: OptionDraft[];
};

let keyCounter = 0;
export function newDraftKey(): string {
  keyCounter += 1;
  return `d${Date.now().toString(36)}_${keyCounter}`;
}

function emptyOption(): OptionDraft {
  return { key: newDraftKey(), name: "", priceDelta: 0, available: true };
}

export function emptyGroup(): OptionGroupDraft {
  return {
    key: newDraftKey(),
    name: "",
    selectionType: "single",
    required: true,
    options: [emptyOption()],
  };
}

interface ProductOptionsEditorProps {
  value: OptionGroupDraft[];
  onChange: (next: OptionGroupDraft[]) => void;
}

export function ProductOptionsEditor({
  value,
  onChange,
}: ProductOptionsEditorProps) {
  // A small activation distance keeps clicks on inputs/buttons from starting a
  // drag; dragging only kicks in after the handle moves a few pixels.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  function addGroup() {
    onChange([...value, emptyGroup()]);
  }

  function updateGroup(key: string, next: OptionGroupDraft) {
    onChange(value.map((g) => (g.key === key ? next : g)));
  }

  function removeGroup(key: string) {
    onChange(value.filter((g) => g.key !== key));
  }

  function handleGroupDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = value.findIndex((g) => g.key === active.id);
    const newIndex = value.findIndex((g) => g.key === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onChange(arrayMove(value, oldIndex, newIndex));
  }

  if (value.length === 0) {
    return <OptionsEmptyState onAdd={addGroup} />;
  }

  return (
    <div className="space-y-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleGroupDragEnd}
      >
        <SortableContext
          items={value.map((g) => g.key)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-4">
            {value.map((group) => (
              <GroupEditor
                key={group.key}
                group={group}
                sensors={sensors}
                onChange={(next) => updateGroup(group.key, next)}
                onRemove={() => removeGroup(group.key)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <button
        type="button"
        onClick={addGroup}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-input text-sm font-semibold text-foreground transition-colors hover:bg-secondary/60"
      >
        <Plus className="size-4" />
        Agregar grupo de opciones
      </button>
    </div>
  );
}

function OptionsEmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-input px-6 py-10 text-center">
      <div className="grid size-12 place-items-center rounded-full border border-border bg-secondary text-muted-foreground">
        <ListPlus className="size-5" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">
        Todavía no cargaste opciones
      </h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
        Las opciones dejan que el cliente arme su pedido: tamaño, punto de
        cocción, agregados y más.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-rest transition-colors hover:bg-[#9A1E12]"
      >
        <Plus className="size-4" />
        Agregar grupo de opciones
      </button>
    </div>
  );
}

const GroupEditor = memo(function GroupEditor({
  group,
  sensors,
  onChange,
  onRemove,
}: {
  group: OptionGroupDraft;
  sensors: ReturnType<typeof useSensors>;
  onChange: (next: OptionGroupDraft) => void;
  onRemove: () => void;
}) {
  const isMulti = group.selectionType === "multi";

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: group.key });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  function patch(partial: Partial<OptionGroupDraft>) {
    onChange({ ...group, ...partial });
  }

  function updateOption(key: string, next: OptionDraft) {
    patch({ options: group.options.map((o) => (o.key === key ? next : o)) });
  }

  function removeOption(key: string) {
    patch({ options: group.options.filter((o) => o.key !== key) });
  }

  function addOption() {
    patch({ options: [...group.options, emptyOption()] });
  }

  function handleOptionDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = group.options.findIndex((o) => o.key === active.id);
    const newIndex = group.options.findIndex((o) => o.key === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    patch({ options: arrayMove(group.options, oldIndex, newIndex) });
  }

  function changeType(next: "single" | "multi") {
    if (next === "multi") {
      patch({
        selectionType: "multi",
        minSelect: group.minSelect ?? (group.required ? 1 : 0),
        maxSelect: group.maxSelect,
      });
    } else {
      patch({ selectionType: "single" });
    }
  }

  const min = group.minSelect ?? 0;
  const max = group.maxSelect ?? 0;

  return (
    <div ref={setNodeRef} style={style} className="rounded-lg border border-input bg-card">
      {/* Header: drag + name + type + obligatorio + delete (min/max wraps below on multi) */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-3">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label="Reordenar grupo"
          className="grid size-9 shrink-0 cursor-grab place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
        <input
          value={group.name}
          onChange={(e) => patch({ name: e.target.value })}
          placeholder="Nombre del grupo (ej. Punto de cocción)"
          aria-label="Nombre del grupo"
          className="h-11 w-40 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <select
          value={group.selectionType}
          onChange={(e) => changeType(e.target.value as "single" | "multi")}
          aria-label="Tipo del grupo"
          className="h-11 shrink-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="single">Una opción</option>
          <option value="multi">Varias opciones</option>
        </select>

        <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm font-medium text-foreground">
          <Switch
            checked={group.required}
            onCheckedChange={(checked) => {
              if (isMulti) {
                patch({
                  required: checked,
                  minSelect: checked ? Math.max(1, min) : 0,
                });
              } else {
                patch({ required: checked });
              }
            }}
            aria-label="Obligatorio"
          />
          Obligatorio
        </label>

        <button
          type="button"
          onClick={onRemove}
          aria-label="Eliminar grupo"
          className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </button>

        {isMulti && (
          <div className="flex basis-full items-center gap-3 pt-1">
            <Stepper
              label="Mín"
              value={min}
              onChange={(next) =>
                patch({
                  minSelect: Math.max(0, next),
                  required: next >= 1,
                })
              }
              minValue={0}
            />
            <Stepper
              label="Máx"
              value={max}
              onChange={(next) =>
                patch({ maxSelect: next <= 0 ? undefined : next })
              }
              minValue={0}
            />
          </div>
        )}
      </div>

      {/* Options */}
      <div className="border-t border-border">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleOptionDragEnd}
        >
          <SortableContext
            items={group.options.map((o) => o.key)}
            strategy={verticalListSortingStrategy}
          >
            {group.options.map((option) => (
              <OptionRow
                key={option.key}
                option={option}
                onChange={(next) => updateOption(option.key, next)}
                onRemove={() => removeOption(option.key)}
              />
            ))}
          </SortableContext>
        </DndContext>

        <button
          type="button"
          onClick={addOption}
          className="flex min-h-11 w-full items-center gap-2 px-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary/50"
        >
          <Plus className="size-4" />
          Agregar opción
        </button>
      </div>
    </div>
  );
});

const OptionRow = memo(function OptionRow({
  option,
  onChange,
  onRemove,
}: {
  option: OptionDraft;
  onChange: (next: OptionDraft) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: option.key });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 border-t border-border bg-card px-3 py-2 first:border-t-0",
        isDragging && "shadow-lift",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label="Reordenar opción"
        className="grid size-8 shrink-0 cursor-grab place-items-center rounded-md text-muted-foreground/70 transition-colors hover:bg-secondary hover:text-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <input
        value={option.name}
        onChange={(e) => onChange({ ...option, name: e.target.value })}
        placeholder="Nombre de la opción"
        aria-label="Nombre de la opción"
        className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <div className="flex h-10 w-[116px] shrink-0 items-center gap-1 rounded-lg border border-input bg-transparent px-2.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        <span className="shrink-0 whitespace-nowrap text-sm font-medium text-muted-foreground">
          + $
        </span>
        <input
          type="number"
          min="0"
          step="1"
          value={option.priceDelta === 0 ? "" : option.priceDelta}
          onChange={(e) =>
            onChange({
              ...option,
              priceDelta: e.target.value === "" ? 0 : Number(e.target.value),
            })
          }
          placeholder="0"
          aria-label="Monto adicional de la opción"
          className="w-full min-w-0 bg-transparent text-sm tabular-nums outline-none placeholder:text-muted-foreground"
        />
      </div>
      <Switch
        checked={option.available}
        onCheckedChange={(checked) => onChange({ ...option, available: checked })}
        aria-label={option.available ? "Disponible" : "No disponible"}
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label="Eliminar opción"
        className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
});

function Stepper({
  label,
  value,
  onChange,
  minValue = 0,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  minValue?: number;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <div className="inline-flex items-center rounded-lg border border-input">
        <button
          type="button"
          onClick={() => onChange(Math.max(minValue, value - 1))}
          aria-label={`Bajar ${label}`}
          className="grid size-9 place-items-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          disabled={value <= minValue}
        >
          <Minus className="size-3.5" strokeWidth={2.4} />
        </button>
        <span className="min-w-[24px] text-center text-sm font-semibold tabular-nums">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          aria-label={`Subir ${label}`}
          className="grid size-9 place-items-center text-muted-foreground transition-colors hover:text-foreground"
        >
          <Plus className="size-3.5" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
