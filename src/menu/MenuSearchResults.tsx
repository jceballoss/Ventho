import type { Doc, Id } from "../../convex/_generated/dataModel";
import { ProductCard, type ProductPromotion } from "@/menu/ProductCard";

type SearchProduct = Doc<"products"> & {
  imageUrl: string | null;
  categoryName: string;
  promotion: ProductPromotion | null;
};

interface MenuSearchResultsProps {
  products: SearchProduct[] | undefined;
  query: string;
  quantityByProduct: Map<string, number>;
  /** Builds the item detail href for a given product id. */
  itemHref: (productId: Id<"products">) => string;
  /** Warms the detail query for a product before navigation. */
  onPrefetchItem?: (productId: Id<"products">) => void;
}

export function MenuSearchResults({
  products,
  query,
  quantityByProduct,
  itemHref,
  onPrefetchItem,
}: MenuSearchResultsProps) {
  // Loading state — Convex returns undefined while fetching
  if (products === undefined) {
    return (
      <div className="grid grid-cols-2 gap-3 pt-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="aspect-4/5 animate-pulse rounded-[14px] bg-muted" />
        ))}
      </div>
    );
  }

  // Empty state
  if (products.length === 0) {
    return (
      <div className="mt-3 rounded-md border border-dashed border-border bg-card p-4 text-center text-sm text-muted-foreground">
        No se encontraron productos para &quot;{query}&quot;
      </div>
    );
  }

  // Group products by categoryId
  const grouped = new Map<Id<"categories">, SearchProduct[]>();
  for (const product of products) {
    const list = grouped.get(product.categoryId);
    if (list) {
      list.push(product);
    } else {
      grouped.set(product.categoryId, [product]);
    }
  }

  return (
    <div className="flex flex-col gap-4 pt-1">
      {Array.from(grouped.entries()).map(([categoryId, items]) => (
        <section key={categoryId}>
          <h2 className="mb-3 text-lg font-semibold text-foreground">
            {items[0].categoryName}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {items.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                imageUrl={product.imageUrl}
                promotion={product.promotion}
                quantity={quantityByProduct.get(product._id) ?? 0}
                href={itemHref(product._id)}
                onPrefetch={
                  onPrefetchItem ? () => onPrefetchItem(product._id) : undefined
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
