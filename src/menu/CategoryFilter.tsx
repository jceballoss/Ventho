import { cn } from "@/lib/utils";
import type { Id } from "../../convex/_generated/dataModel";
import type { Doc } from "../../convex/_generated/dataModel";

interface CategoryFilterProps {
  categories: Doc<"categories">[];
  selectedId: Id<"categories"> | null;
  onSelect: (id: Id<"categories"> | null) => void;
}

const chipClass = (active: boolean) =>
  cn(
    "inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border px-[15px] text-[13px] font-semibold whitespace-nowrap transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-card text-muted-foreground hover:bg-secondary",
  );

export function CategoryFilter({
  categories,
  selectedId,
  onSelect,
}: CategoryFilterProps) {
  if (categories.length === 0) return null;

  return (
    <div className="sticky top-0 z-10 -mx-4 bg-background/90 px-4 pb-2.5 pt-2 backdrop-blur-sm backdrop-saturate-150">
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">
        {/* "Todos" chip — clears filter */}
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={chipClass(selectedId === null)}
        >
          Todos
        </button>

        {categories.map((category) => (
          <button
            key={category._id}
            type="button"
            onClick={() => onSelect(category._id)}
            className={chipClass(selectedId === category._id)}
          >
            {category.name}
          </button>
        ))}
      </div>
    </div>
  );
}
