import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Id } from "../../convex/_generated/dataModel";

export type PickerOption = {
  _id: Id<"options">;
  name: string;
  priceDelta: number;
  available: boolean;
};

export type PickerOptionGroup = {
  _id: Id<"optionGroups">;
  name: string;
  selectionType: "single" | "multi";
  required: boolean;
  minSelect?: number;
  maxSelect?: number;
  options: PickerOption[];
};

/** groupId → selected option ids */
export type OptionSelection = Record<string, string[]>;

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

function groupHint(group: PickerOptionGroup): string {
  if (group.selectionType === "single") {
    return group.required
      ? "Obligatorio · selecciona 1"
      : "Opcional · selecciona 1";
  }
  const min = group.minSelect ?? (group.required ? 1 : 0);
  const max = group.maxSelect;
  if (max !== undefined && min > 0) return `Selecciona entre ${min} y ${max}`;
  if (max !== undefined) return `Hasta ${max}`;
  if (min > 0) return `Selecciona al menos ${min}`;
  return "Opcional";
}

/** Seed selection with defaults for required single-select groups. */
export function buildDefaultSelection(
  groups: PickerOptionGroup[],
  prev: OptionSelection = {},
): OptionSelection {
  const next = { ...prev };
  let changed = false;
  for (const group of groups) {
    if (next[group._id] !== undefined) continue;
    changed = true;
    if (group.selectionType === "single" && group.required) {
      const first = group.options.find((o) => o.available);
      next[group._id] = first ? [first._id] : [];
    } else {
      next[group._id] = [];
    }
  }
  return changed ? next : prev;
}

export function toggleOptionSelection(
  prev: OptionSelection,
  groupId: string,
  optionId: string,
  selectionType: "single" | "multi",
  required: boolean,
  maxSelect: number | undefined,
): OptionSelection {
  const current = prev[groupId] ?? [];
  if (selectionType === "single") {
    if (current.includes(optionId) && !required) {
      return { ...prev, [groupId]: [] };
    }
    return { ...prev, [groupId]: [optionId] };
  }
  if (current.includes(optionId)) {
    return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
  }
  if (maxSelect !== undefined && current.length >= maxSelect) {
    return prev;
  }
  return { ...prev, [groupId]: [...current, optionId] };
}

export function isOptionSelectionValid(
  groups: PickerOptionGroup[],
  selection: OptionSelection,
): boolean {
  for (const group of groups) {
    const count = (selection[group._id] ?? []).length;
    if (group.selectionType === "single") {
      if (group.required && count !== 1) return false;
    } else {
      const min = group.minSelect ?? (group.required ? 1 : 0);
      const max = group.maxSelect;
      if (count < min) return false;
      if (max !== undefined && count > max) return false;
    }
  }
  return true;
}

type ProductOptionsPickerProps = {
  optionGroups: PickerOptionGroup[];
  selection: OptionSelection;
  onSelectionChange: (selection: OptionSelection) => void;
  className?: string;
};

export function ProductOptionsPicker({
  optionGroups,
  selection,
  onSelectionChange,
  className,
}: ProductOptionsPickerProps) {
  if (optionGroups.length === 0) return null;

  return (
    <div className={cn("space-y-6", className)}>
      {optionGroups.map((group) => {
        const chosen = selection[group._id] ?? [];
        const isMulti = group.selectionType === "multi";
        return (
          <section key={group._id}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-semibold text-foreground">
                {group.name}
              </h2>
              <span className="text-xs font-medium text-muted-foreground">
                {groupHint(group)}
              </span>
            </div>
            <div className="mt-2 overflow-hidden rounded-[14px] border border-border">
              {group.options.map((option, idx) => {
                const isChosen = chosen.includes(option._id);
                const optionDisabled = !option.available;
                return (
                  <button
                    key={option._id}
                    type="button"
                    disabled={optionDisabled}
                    onClick={() =>
                      onSelectionChange(
                        toggleOptionSelection(
                          selection,
                          group._id,
                          option._id,
                          group.selectionType,
                          group.required,
                          group.maxSelect,
                        ),
                      )
                    }
                    className={cn(
                      "flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors",
                      idx > 0 && "border-t border-border",
                      optionDisabled
                        ? "cursor-not-allowed opacity-50"
                        : "hover:bg-secondary/50 active:bg-secondary",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center border transition-colors",
                        isMulti ? "rounded-[6px]" : "rounded-full",
                        isChosen
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/40",
                      )}
                    >
                      {isChosen && (
                        <Check className="size-3.5" strokeWidth={3} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
                      {option.name}
                      {optionDisabled && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          Sin stock
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-muted-foreground">
                      {option.priceDelta > 0
                        ? `+ ${formatPrice(option.priceDelta)}`
                        : option.priceDelta < 0
                          ? `- ${formatPrice(Math.abs(option.priceDelta))}`
                          : "Incluido"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
