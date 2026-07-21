import { useParams, Link, useSearchParams } from "react-router";
import { useQuery, useMutation } from "@/lib/convex";
import { ShoppingCart } from "lucide-react";
import { useEffect, useRef, useState, useDeferredValue, useMemo } from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { ProductCard } from "@/menu/ProductCard";
import { VendorHero } from "@/menu/VendorHero";
import { CategoryFilter } from "@/menu/CategoryFilter";
import { MenuSearchResults } from "@/menu/MenuSearchResults";
import { TableContextBanner } from "@/menu/TableContextBanner";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { useCart } from "@/shared/hooks/useCart";
import { usePrefetchQuery } from "@/shared/hooks/usePrefetchQuery";
import type { ProductPromotion } from "@/menu/ProductCard";
import { cn } from "@/lib/utils";

type ProductWithImage = Doc<"products"> & {
  imageUrl: string | null;
  promotion: ProductPromotion | null;
};

const priceFormatter = new Intl.NumberFormat("es", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function MenuPage() {
  const { slug, branchSlug } = useParams<{ slug: string; branchSlug: string }>();
  const menu = useQuery(
    api.menu.getByBranchSlug,
    slug && branchSlug ? { vendorSlug: slug, branchSlug } : "skip",
  );
  const { items, itemCount, total, vendorSlug, branchSlug: cartBranchSlug, isEmpty } = useCart();
  const prefetch = usePrefetchQuery();
  const prefetchItem = (productId: Id<"products">) =>
    prefetch(api.menu.getProduct, { productId });

  // Map productId → total quantity in cart (summed across option variants),
  // for the "in cart" badges.
  const quantityByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
    }
    return map;
  }, [items]);
  const [selectedCategory, setSelectedCategory] =
    useState<Id<"categories"> | null>(null);
  const categoryRefs = useRef<Map<string, HTMLElement | null>>(new Map());

  // --- Table context ---
  const [searchParams] = useSearchParams();
  const tableIdParam = searchParams.get("table");
  const tableSuffix = tableIdParam ? `?table=${tableIdParam}` : "";

  const table = useQuery(
    api.tables.get,
    tableIdParam ? { tableId: tableIdParam as Id<"tables"> } : "skip",
  );

  const openOrCreate = useMutation(api.tableSessions.openOrCreate);
  const [tableSessionId, setTableSessionId] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const tableInitRef = useRef(false);

  // Recover table session from sessionStorage on mount
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("ventho_table_session");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.tableSessionId) {
          setTableSessionId(parsed.tableSessionId);
        }
      }
    } catch {
      // Corrupted data, ignore
    }
  }, []);

  // Open or join table session when ?table= param is present
  useEffect(() => {
    if (!tableIdParam || !table || tableInitRef.current) return;
    tableInitRef.current = true;

    openOrCreate({ tableId: tableIdParam as Id<"tables"> })
      .then((sessionId) => {
        setTableSessionId(sessionId);
        try {
          sessionStorage.setItem(
            "ventho_table_session",
            JSON.stringify({ tableSessionId: sessionId, tableName: table.name }),
          );
        } catch {
          // sessionStorage unavailable, continue anyway
        }
      })
      .catch((err) => {
        const message =
          err instanceof Error ? err.message : "Error al acceder a la mesa";
        toast.error(message);
        // Continue without table context — don't block menu
      });
  }, [tableIdParam, table, openOrCreate]);

  // Read table name from sessionStorage for banner display
  const storedTableName = (() => {
    try {
      const stored = sessionStorage.getItem("ventho_table_session");
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.tableName as string | undefined;
      }
    } catch {
      // ignore
    }
    return undefined;
  })();

  const showTableBanner =
    tableIdParam !== null &&
    tableSessionId !== null &&
    !bannerDismissed &&
    !!storedTableName;
  // --- End table context ---

  // Floating cart pulse — triggers when itemCount changes
  const [cartPulse, setCartPulse] = useState(false);
  const prevCountRef = useRef(itemCount);
  useEffect(() => {
    if (prevCountRef.current !== itemCount) {
      setCartPulse(true);
      const timer = setTimeout(() => setCartPulse(false), 300);
      prevCountRef.current = itemCount;
      return () => clearTimeout(timer);
    }
  }, [itemCount]);

  // Search state — useDeferredValue keeps input responsive while deferring Convex subscription
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDeferredValue(searchQuery);

  const searchResults = useQuery(
    api.menu.searchProducts,
    menu && debouncedQuery.trim().length > 0
      ? {
          vendorId: menu.vendor._id,
          branchId: menu.branch._id,
          query: debouncedQuery,
        }
      : "skip",
  );

  const isSearching = searchQuery.trim().length > 0;

  // Track session transitions for toast notification (must be before any early returns)
  const prevActive = useRef<boolean | null>(null);
  useEffect(() => {
    if (menu === null || menu === undefined) return;
    const { session } = menu;
    // Only fire toast on transition from active → inactive (skip initial load)
    if (
      prevActive.current !== null &&
      session.active === false &&
      prevActive.current === true
    ) {
      toast.info("Este negocio cerró la recepción de pedidos");
    }
    prevActive.current = session.active;
  }, [menu]);

  const itemHref = (productId: Id<"products">) =>
    `/m/${slug}/${branchSlug}/item/${productId}${tableSuffix}`;

  if (menu === undefined) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (menu === null) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center px-4">
        <h2 className="text-2xl font-bold mb-2">Negocio no encontrado</h2>
        <p className="text-muted-foreground mb-6">
          El menú que buscas no existe o fue desactivado.
        </p>
        <Link
          to="/"
          className="text-primary hover:underline text-sm font-medium"
        >
          Volver al inicio
        </Link>
      </div>
    );
  }

  const { vendor, categories, session } = menu;

  function handleCategorySelect(id: Id<"categories"> | null) {
    setSelectedCategory(id);
    if (id) {
      const el = categoryRefs.current.get(id);
      el?.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  // Determine which category sections to show.
  // `categories` already excludes empty ones (filtered server-side).
  const visibleCategories =
    selectedCategory === null
      ? categories
      : categories.filter((c) => c._id === selectedCategory);

  const showCart = !isEmpty && vendorSlug === slug && (cartBranchSlug === branchSlug || !cartBranchSlug) && session.active;

  return (
    <div className={showCart ? "pb-28" : "pb-6"}>
      {/* Hero: cover + back/search/share + vendor identity */}
      <VendorHero
        vendor={vendor}
        coverUrl={vendor.coverUrl}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        compact={isSearching}
      />

      {/* Search results replace the normal category view when searching */}
      {isSearching ? (
        <div className="px-4">
          <p className="mb-1 mt-3 text-xs font-medium tracking-wide text-muted-foreground">
            Resultados para &quot;{searchQuery.trim()}&quot;
          </p>
          <MenuSearchResults
            products={searchResults?.products}
            query={searchQuery.trim()}
            quantityByProduct={quantityByProduct}
            itemHref={itemHref}
            onPrefetchItem={prefetchItem}
          />
        </div>
      ) : !session.active ? (
        <div className="grid min-h-[55vh] place-items-center px-6 text-center">
          <p className="text-base font-medium text-muted-foreground">
            El negocio no está recibiendo pedidos en este momento
          </p>
        </div>
      ) : categories.length === 0 ? (
        <div className="grid min-h-[55vh] place-items-center px-6 text-center">
          <p className="text-base font-medium text-muted-foreground">
            Este menú está vacío por ahora.
          </p>
        </div>
      ) : (
        <>
          {/* Table context banner */}
          {showTableBanner && storedTableName && (
            <div className="px-4 pt-3">
              <TableContextBanner
                tableName={storedTableName}
                onDismiss={() => setBannerDismissed(true)}
              />
            </div>
          )}

          {/* Chips + sections live in the same container so the chips stay
              sticky while scrolling through every section (sticky is bound to
              its parent's box). */}
          <div className="px-4 pt-3.5">
            <CategoryFilter
              categories={categories}
              selectedId={selectedCategory}
              onSelect={handleCategorySelect}
            />

            {/* Product sections — 2-col grid */}
            <div className="flex flex-col gap-5 pt-2">
              {visibleCategories.map((category) => (
                <section
                  key={category._id}
                  ref={(el) => {
                    categoryRefs.current.set(category._id, el);
                  }}
                  className="scroll-mt-16"
                >
                  <h2 className="mb-3 text-lg font-semibold text-foreground">
                    {category.name}
                  </h2>
                  <div className="grid grid-cols-2 gap-3">
                    {category.products.map((product) => {
                      const productWithImage = product as ProductWithImage;
                      return (
                        <ProductCard
                          key={product._id}
                          product={product}
                          imageUrl={productWithImage.imageUrl}
                          promotion={productWithImage.promotion}
                          quantity={quantityByProduct.get(product._id) ?? 0}
                          href={itemHref(product._id)}
                          onPrefetch={() => prefetchItem(product._id)}
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Floating cart bar — the one primary Fuego CTA, hidden when inactive */}
      {showCart && (
        <div
          className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] px-3 pt-2"
          style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <Link
            to={`/m/${slug}/${branchSlug}/cart${tableSuffix}`}
            className="flex min-h-[54px] items-center justify-between gap-3 rounded-[14px] bg-primary px-4 py-2.5 text-primary-foreground shadow-float transition-colors hover:bg-[#9A1E12]"
          >
            <span className="inline-flex min-w-0 items-center gap-2 text-[15px] font-semibold">
              <ShoppingCart className="size-[19px] shrink-0" />
              <span
                className={cn(
                  "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#9A1E12] px-1.5 text-[11px] font-bold tabular-nums",
                  cartPulse && "animate-cart-pulse",
                )}
              >
                {itemCount}
              </span>
              <span className="truncate">
                Ver carrito · {itemCount} {itemCount === 1 ? "ítem" : "ítems"}
              </span>
            </span>
            <span className="whitespace-nowrap text-base font-bold tabular-nums">
              {priceFormatter.format(total)}
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
