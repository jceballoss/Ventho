import type { Id, Doc } from "../../../convex/_generated/dataModel";

export type MenuBuilderItem = {
  id: Id<"categories"> | Id<"products">;
  name: string;
  type: "category" | "product";
  menuVisible: boolean;
  menuOrder: number;
  sortOrder: number;
  /** Only for products */
  categoryId?: Id<"categories">;
  categoryName?: string;
  imageUrl?: string | null;
  price?: number;
  /** Raw Convex doc (for mutations that need full doc) */
  doc: Doc<"categories"> | Doc<"products">;
};

export interface DragData {
  type: "category" | "product";
  id: string;
  sourceZone: "palette" | "canvas";
  categoryId?: string;
}

export interface CategorySection {
  category: Doc<"categories">;
  products: Doc<"products">[];
}
