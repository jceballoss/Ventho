import { Search, Package, Plus, ChevronRight, ImageIcon, X } from "lucide-react";
import { Input } from "@/shared/ui/input";
import { Link } from "react-router";
import { useState, useMemo, useEffect, useCallback } from "react";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { MenuBuilderItem } from "./MenuBuilderPage/MenuBuilderPage.types";
import { ARIA_LABELS } from "./MenuBuilderPage/MenuBuilderPage.constants";
import { buttonVariants } from "@/shared/ui/button";
import {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from "@/shared/ui/drawer";
import { cn } from "@/lib/utils";
import { formatMenuPrice } from "./menuFormat";

interface HiddenItemsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawerCategories: Doc<"categories">[];
  drawerProducts: Doc<"products">[];
  drawerItems: MenuBuilderItem[];
  paletteItems: MenuBuilderItem[];
  hiddenCount: number;
  onToggleVisibility: (item: MenuBuilderItem) => void;
  onPublishSingleProduct: (productId: Id<"products">) => void;
}

function DrawerProductRow({
  item,
  categoryHidden,
  onAdd,
  tourTarget,
}: {
  item: MenuBuilderItem;
  categoryHidden: boolean;
  onAdd: () => void;
  tourTarget?: boolean;
}) {
  return (
    <li className="flex items-center gap-2.5 min-h-[52px] rounded-[10px] border border-border bg-background px-2.5 py-1.5 transition-shadow duration-150 hover:shadow-rest">
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          className="size-10 shrink-0 rounded-md object-cover border border-border"
        />
      ) : (
        <div className="size-10 shrink-0 rounded-md border border-border bg-muted flex items-center justify-center text-muted-foreground">
          <ImageIcon className="size-4" />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
        {item.price != null && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {formatMenuPrice(item.price)}
          </p>
        )}
        {categoryHidden && (
          <p className="text-xs text-muted-foreground">Categoría oculta</p>
        )}
      </div>

      <button
        type="button"
        id={tourTarget ? "tour-menu-first-add" : undefined}
        onClick={onAdd}
        aria-label={`${ARIA_LABELS.showOnMenu}: ${item.name}`}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-rest transition-colors duration-150 hover:bg-[#9A1E12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none"
      >
        <Plus className="size-4" />
      </button>
    </li>
  );
}

function DrawerCategorySection({
  category,
  productCount,
  categoryHidden,
  onPublishCategory,
  children,
}: {
  category: Doc<"categories">;
  productCount: number;
  categoryHidden: boolean;
  onPublishCategory?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-[12px] border border-border bg-background overflow-hidden">
      <div className="min-h-[48px] flex items-center gap-1 px-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-2.5 px-2 text-left transition-colors duration-150"
        >
          <ChevronRight
            className={cn(
              "size-[18px] shrink-0 text-muted-foreground transition-transform duration-150",
              open && "rotate-90",
            )}
          />
          <span className="text-sm font-semibold text-foreground truncate">
            {category.name}
          </span>
          {categoryHidden && (
            <span className="shrink-0 inline-flex items-center min-h-5 rounded-full bg-secondary px-2 text-xs font-medium text-muted-foreground">
              Oculta
            </span>
          )}
          <span className="ml-auto inline-flex items-center min-h-6 rounded-full border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground tabular-nums shrink-0">
            {productCount} producto{productCount !== 1 ? "s" : ""}
          </span>
        </button>

        {categoryHidden && onPublishCategory && (
          <button
            type="button"
            onClick={onPublishCategory}
            aria-label={`Publicar categoría ${category.name}`}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-rest transition-colors duration-150 hover:bg-[#9A1E12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none"
          >
            <Plus className="size-4" />
          </button>
        )}
      </div>
      {open && productCount > 0 && (
        <ul className="flex flex-col gap-1.5 p-2 pt-1 list-none">{children}</ul>
      )}
    </div>
  );
}

export function HiddenItemsDrawer({
  open,
  onOpenChange,
  drawerCategories,
  drawerProducts,
  drawerItems,
  paletteItems,
  hiddenCount,
  onToggleVisibility,
  onPublishSingleProduct,
}: HiddenItemsDrawerProps) {
  const [search, setSearch] = useState("");

  const productItemById = useMemo(() => {
    const map = new Map<string, MenuBuilderItem>();
    for (const i of drawerItems) {
      if (i.type === "product") map.set(i.id as string, i);
    }
    return map;
  }, [drawerItems]);

  const categoryItemById = useMemo(() => {
    const map = new Map<string, MenuBuilderItem>();
    for (const i of paletteItems) {
      if (i.type === "category") map.set(i.id as string, i);
    }
    return map;
  }, [paletteItems]);

  const q = search.trim().toLowerCase();

  const productsByCategory = useMemo(() => {
    const map = new Map<string, Doc<"products">[]>();
    for (const p of drawerProducts) {
      if (q && !p.name.toLowerCase().includes(q)) continue;
      const key = p.categoryId as string;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return map;
  }, [drawerProducts, q]);

  const visibleCategories = useMemo(
    () =>
      drawerCategories.filter((c) => {
        if (!q) return true;
        if (c.name.toLowerCase().includes(q)) return true;
        return (productsByCategory.get(c._id as string)?.length ?? 0) > 0;
      }),
    [drawerCategories, productsByCategory, q],
  );

  const uncategorized = useMemo(
    () =>
      drawerProducts.filter(
        (p) =>
          !drawerCategories.some((c) => c._id === p.categoryId) &&
          (!q || p.name.toLowerCase().includes(q)),
      ),
    [drawerProducts, drawerCategories, q],
  );

  const hasAny = drawerProducts.length > 0;
  const hasResults = visibleCategories.length > 0 || uncategorized.length > 0;

  const firstTourProductId = useMemo(() => {
    for (const cat of visibleCategories) {
      const prods = productsByCategory.get(cat._id as string) ?? [];
      for (const p of prods) {
        if (productItemById.get(p._id as string)) return p._id as string;
      }
    }
    for (const p of uncategorized) {
      if (productItemById.get(p._id as string)) return p._id as string;
    }
    return undefined;
  }, [visibleCategories, productsByCategory, uncategorized, productItemById]);

  const handleAddProduct = useCallback(
    (product: MenuBuilderItem, category: Doc<"categories">) => {
      const categoryHidden = !(category.menuVisible ?? false);
      if (categoryHidden) {
        onPublishSingleProduct(product.id as Id<"products">);
        return;
      }
      onToggleVisibility(product);
    },
    [onPublishSingleProduct, onToggleVisibility],
  );

  useEffect(() => {
    if (!open || !firstTourProductId) return;
    const timers = [120, 300, 550].map((ms) =>
      window.setTimeout(() => window.dispatchEvent(new Event("resize")), ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [open, firstTourProductId]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="right" modal>
      <DrawerPortal>
        <DrawerOverlay className="fixed inset-0 z-40 bg-black/30 data-open:animate-in data-open:fade-in-0 data-open:duration-150 data-closed:animate-out data-closed:fade-out-0 data-closed:duration-150 motion-reduce:transition-none" />
        <DrawerContent
          id="tour-menu-hidden-items"
          className={cn(
            "fixed z-50 flex flex-col bg-card shadow-raised outline-none",
            "inset-y-0 right-0 w-full sm:max-w-[420px] md:max-w-[480px] rounded-l-[14px] border-l border-border",
            "data-open:animate-in data-open:slide-in-from-right data-open:duration-200",
            "data-closed:animate-out data-closed:slide-out-to-right data-closed:duration-150",
            "motion-reduce:transition-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none",
          )}
        >
          <DrawerHeader className="shrink-0 flex flex-row items-start justify-between gap-3 border-b border-border px-5 py-4 text-left">
            <div className="min-w-0">
              <DrawerTitle className="text-lg font-semibold text-foreground">
                Items ocultos
              </DrawerTitle>
              <DrawerDescription className="mt-1 text-sm text-muted-foreground">
                {hiddenCount > 0
                  ? `${hiddenCount} pendiente${hiddenCount !== 1 ? "s" : ""} de publicar. Tocá + para sumarlos a la carta.`
                  : "Todo tu catálogo está publicado en la carta."}
              </DrawerDescription>
            </div>
            <DrawerClose
              className="flex items-center justify-center size-11 shrink-0 rounded-[10px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Cerrar panel de items ocultos"
            >
              <X className="size-[18px]" />
            </DrawerClose>
          </DrawerHeader>

          {!hasAny ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="size-12 rounded-xl bg-muted flex items-center justify-center mb-3">
                <Package className="size-6 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Todo tu catálogo está publicado en la carta.
              </p>
              <Link
                to="/dashboard/stock"
                className={cn(buttonVariants({ variant: "outline", size: "touch" }))}
              >
                Crear productos en Stock
              </Link>
            </div>
          ) : (
            <>
              <div className="shrink-0 px-4 pt-4 pb-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    placeholder={ARIA_LABELS.searchPlaceholder}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 h-11 bg-background"
                    aria-label="Buscar items ocultos"
                  />
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-auto px-4 pb-4 flex flex-col gap-2">
                {!hasResults ? (
                  <div className="rounded-[10px] border border-dashed border-border bg-secondary/30 px-4 py-8 text-center">
                    <h3 className="text-sm font-semibold text-foreground">
                      No encontramos items para mostrar.
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Probá otra búsqueda o revisá Stock para cargar productos nuevos.
                    </p>
                  </div>
                ) : (
                  <>
                    {visibleCategories.map((cat) => {
                      const prods = productsByCategory.get(cat._id as string) ?? [];
                      const categoryHidden = !(cat.menuVisible ?? false);
                      const categoryItem = categoryItemById.get(cat._id as string);

                      return (
                        <DrawerCategorySection
                          key={cat._id}
                          category={cat}
                          productCount={prods.length}
                          categoryHidden={categoryHidden}
                          onPublishCategory={
                            categoryHidden && categoryItem
                              ? () => onToggleVisibility(categoryItem)
                              : undefined
                          }
                        >
                          {prods.map((p) => {
                            const item = productItemById.get(p._id as string);
                            if (!item) return null;
                            return (
                              <DrawerProductRow
                                key={p._id}
                                item={item}
                                categoryHidden={categoryHidden}
                                onAdd={() => handleAddProduct(item, cat)}
                                tourTarget={(p._id as string) === firstTourProductId}
                              />
                            );
                          })}
                        </DrawerCategorySection>
                      );
                    })}

                    {uncategorized.length > 0 && (
                      <ul className="flex flex-col gap-1.5 list-none">
                        {uncategorized.map((p) => {
                          const item = productItemById.get(p._id as string);
                          if (!item) return null;
                          return (
                            <DrawerProductRow
                              key={p._id}
                              item={item}
                              categoryHidden={false}
                              onAdd={() => onToggleVisibility(item)}
                              tourTarget={(p._id as string) === firstTourProductId}
                            />
                          );
                        })}
                      </ul>
                    )}
                  </>
                )}

                <div className="pt-2 flex justify-center">
                  <Link
                    to="/dashboard/stock"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    <Package className="size-3.5" />
                    Crear productos en Stock
                  </Link>
                </div>
              </div>
            </>
          )}
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}
