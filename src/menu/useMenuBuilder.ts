import { useMemo, useCallback, useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import type { Id, Doc } from "../../convex/_generated/dataModel";
import type { MenuBuilderItem, CategorySection } from "./MenuBuilderPage/MenuBuilderPage.types";
import { LIVE_REGION_MESSAGES } from "./MenuBuilderPage/MenuBuilderPage.constants";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";

type ProductWithImage = Doc<"products"> & { imageUrl: string | null };

type MenuBuilderResult = {
  isLoading: boolean;
  vendor: Doc<"vendors"> | undefined;
  paletteCategories: Doc<"categories">[];
  paletteProducts: Doc<"products">[];
  drawerCategories: Doc<"categories">[];
  drawerProducts: ProductWithImage[];
  canvasSections: CategorySection[];
  paletteItems: MenuBuilderItem[];
  drawerItems: MenuBuilderItem[];
  canvasItems: MenuBuilderItem[];
  categoryMap: Map<Id<"categories">, string>;
  handleToggleVisibility: (item: MenuBuilderItem) => void;
  handlePublishSingleProduct: (productId: Id<"products">) => void;
  handleMoveUp: (item: MenuBuilderItem) => void;
  handleMoveDown: (item: MenuBuilderItem) => void;
  liveMessage: string;
  reportSuccess: (message: string) => void;
};

export function useMenuBuilder(): MenuBuilderResult {
  const [liveMessage, setLiveMessage] = useState("");

  const reportSuccess = useCallback((message: string) => {
    toast.success(message);
    setLiveMessage(message);
  }, []);

  const { vendor, branch } = useActiveBranch();

  const allCategories = useQuery(
    api.categories.listByVendor,
    vendor && branch
      ? { vendorId: vendor._id, branchId: branch._id }
      : "skip",
  );
  const rawProducts = useQuery(
    api.products.listByVendor,
    vendor && branch
      ? { vendorId: vendor._id, branchId: branch._id }
      : "skip",
  );
  const allProducts = rawProducts as ProductWithImage[] | undefined;

  // Mutations
  const setCategoryVisible = useMutation(api.categories.setMenuVisible);
  const updateCategoryOrder = useMutation(api.categories.updateMenuOrder);
  const setProductVisible = useMutation(api.products.setMenuVisible);
  const publishSingleToMenu = useMutation(api.products.publishSingleToMenu);
  const updateProductOrder = useMutation(api.products.updateMenuOrder);

  const reportRemovedWithUndo = useCallback(
    (item: MenuBuilderItem, message: string) => {
      setLiveMessage(message);
      toast.success(message, {
        duration: 5000,
        action: {
          label: "Deshacer",
          onClick: () => {
            void (async () => {
              try {
                if (item.type === "category") {
                  await setCategoryVisible({
                    id: item.id as Id<"categories">,
                    menuVisible: true,
                  });
                } else {
                  await setProductVisible({
                    id: item.id as Id<"products">,
                    menuVisible: true,
                  });
                }
                reportSuccess(LIVE_REGION_MESSAGES.itemAddedToMenu(item.name));
              } catch {
                toast.error("No se pudo deshacer");
              }
            })();
          },
        },
      });
    },
    [setCategoryVisible, setProductVisible, reportSuccess],
  );

  const isLoading = allCategories === undefined || allProducts === undefined;

  // Split into palette (menuVisible=false) and canvas (menuVisible=true)
  const { paletteCategories, paletteProducts, drawerCategories, drawerProducts, canvasSections } =
    useMemo(() => {
    if (!allCategories || !allProducts) {
      return {
        paletteCategories: [],
        paletteProducts: [],
        drawerCategories: [],
        drawerProducts: [],
        canvasSections: [],
      };
    }

    const hiddenCategoryIds = new Set(
      allCategories
        .filter((c) => !(c.menuVisible ?? false))
        .map((c) => c._id),
    );

    // Palette categories: not menuVisible, sorted by sortOrder
    const paletteCats = allCategories
      .filter((c) => !(c.menuVisible ?? false))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Palette products: not menuVisible, sorted by sortOrder
    const paletteProds = allProducts
      .filter((p) => !(p.menuVisible ?? false))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Drawer products: off-menu individually OR because their category is hidden
    const drawerProds = allProducts
      .filter(
        (p) =>
          !(p.menuVisible ?? false) || hiddenCategoryIds.has(p.categoryId),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const drawerCategoryIds = new Set<Id<"categories">>([
      ...paletteCats.map((c) => c._id),
      ...drawerProds.map((p) => p.categoryId),
    ]);

    const drawerCats = allCategories
      .filter((c) => drawerCategoryIds.has(c._id))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Canvas sections: menuVisible categories sorted by menuOrder
    const canvasCats = allCategories
      .filter((c) => c.menuVisible === true)
      .sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

    const sections: CategorySection[] = canvasCats.map((cat) => {
      const prods = allProducts
        .filter(
          (p) =>
            p.categoryId === cat._id &&
            p.menuVisible === true,
        )
        .sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));
      return { category: cat, products: prods };
    });

    return {
      paletteCategories: paletteCats,
      paletteProducts: paletteProds,
      drawerCategories: drawerCats,
      drawerProducts: drawerProds,
      canvasSections: sections,
    };
  }, [allCategories, allProducts]);

  // Flattened items for DnD context
  const paletteItems: MenuBuilderItem[] = useMemo(
    () => [
      ...paletteCategories.map((c) => ({
        id: c._id,
        name: c.name,
        type: "category" as const,
        menuVisible: c.menuVisible ?? false,
        menuOrder: c.menuOrder ?? c.sortOrder,
        sortOrder: c.sortOrder,
        doc: c,
      })),
      ...paletteProducts.map((p) => ({
        id: p._id,
        name: p.name,
        type: "product" as const,
        menuVisible: p.menuVisible ?? false,
        menuOrder: p.menuOrder ?? p.sortOrder,
        sortOrder: p.sortOrder,
        categoryId: p.categoryId,
        categoryName: allCategories?.find((c) => c._id === p.categoryId)?.name ?? "",
        imageUrl: (p as ProductWithImage).imageUrl,
        price: p.price,
        doc: p,
      })),
    ],
    [paletteCategories, paletteProducts, allCategories],
  );

  const drawerItems: MenuBuilderItem[] = useMemo(
    () =>
      drawerProducts.map((p) => ({
        id: p._id,
        name: p.name,
        type: "product" as const,
        menuVisible: p.menuVisible ?? false,
        menuOrder: p.menuOrder ?? p.sortOrder,
        sortOrder: p.sortOrder,
        categoryId: p.categoryId,
        categoryName: allCategories?.find((c) => c._id === p.categoryId)?.name ?? "",
        imageUrl: p.imageUrl,
        price: p.price,
        doc: p,
      })),
    [drawerProducts, allCategories],
  );

  const canvasItems: MenuBuilderItem[] = useMemo(
    () =>
      canvasSections.flatMap((section) => [
        {
          id: section.category._id,
          name: section.category.name,
          type: "category" as const,
          menuVisible: section.category.menuVisible ?? false,
          menuOrder: section.category.menuOrder ?? section.category.sortOrder,
          sortOrder: section.category.sortOrder,
          doc: section.category,
        },
        ...section.products.map((p) => ({
          id: p._id,
          name: p.name,
          type: "product" as const,
          menuVisible: p.menuVisible ?? false,
          menuOrder: p.menuOrder ?? p.sortOrder,
          sortOrder: p.sortOrder,
          categoryId: p.categoryId,
          categoryName: allCategories?.find((c) => c._id === p.categoryId)?.name ?? "",
          imageUrl: (p as ProductWithImage).imageUrl,
          price: p.price,
          doc: p,
        })),
      ]),
    [canvasSections, allCategories],
  );

  const categoryMap: Map<Id<"categories">, string> = useMemo(
    () =>
      allCategories
        ? new Map(allCategories.map((c) => [c._id, c.name]))
        : new Map(),
    [allCategories],
  );

  // ── Button alternatives ──
  const handleToggleVisibility = useCallback(
    async (item: MenuBuilderItem) => {
      const willShow = !item.menuVisible;

      if (!willShow && item.type === "category") {
        const section = canvasSections.find((s) => s.category._id === item.id);
        const count = section?.products.length ?? 0;
        if (
          count > 0 &&
          !confirm(
            `¿Sacar "${item.name}" de la carta? ${count} producto${count !== 1 ? "s" : ""} dejarán de verse para clientes.`,
          )
        ) {
          return;
        }
      }

      try {
        if (item.type === "category") {
          await setCategoryVisible({
            id: item.id as Id<"categories">,
            menuVisible: willShow,
          });
        } else {
          await setProductVisible({
            id: item.id as Id<"products">,
            menuVisible: willShow,
          });
        }
        if (willShow) {
          reportSuccess(LIVE_REGION_MESSAGES.itemAddedToMenu(item.name));
        } else {
          reportRemovedWithUndo(
            item,
            LIVE_REGION_MESSAGES.itemRemovedFromMenu(item.name),
          );
        }
      } catch {
        toast.error("Error al cambiar visibilidad");
      }
    },
    [
      canvasSections,
      setCategoryVisible,
      setProductVisible,
      reportSuccess,
      reportRemovedWithUndo,
    ],
  );

  const handlePublishSingleProduct = useCallback(
    async (productId: Id<"products">) => {
      const product = allProducts?.find((p) => p._id === productId);
      try {
        await publishSingleToMenu({ productId });
        reportSuccess(
          LIVE_REGION_MESSAGES.itemAddedToMenu(product?.name ?? "Producto"),
        );
      } catch {
        toast.error("Error al publicar el producto");
      }
    },
    [allProducts, publishSingleToMenu, reportSuccess],
  );

  const handleMoveUp = useCallback(
    async (item: MenuBuilderItem) => {
      if (!item.menuVisible) return;
      try {
        if (item.type === "category") {
          const cats = canvasSections.map((s) => s.category);
          const idx = cats.findIndex((c) => c._id === item.id);
          if (idx <= 0) return;
          // Swap with previous
          const newOrder = cats.map((c, i) => ({
            id: c._id,
            menuOrder: i === idx - 1 ? cats[idx]!.menuOrder ?? 0 : i === idx ? cats[idx - 1]!.menuOrder ?? 0 : c.menuOrder ?? i,
          }));
          newOrder.sort((a, b) => a.menuOrder - b.menuOrder);
          await updateCategoryOrder({
            items: newOrder.map((n, i) => ({ id: n.id, menuOrder: i })),
          });
          reportSuccess(
            LIVE_REGION_MESSAGES.categoryMoved(item.name, idx),
          );
        } else {
          const section = canvasSections.find((s) =>
            s.products.some((p) => p._id === item.id),
          );
          if (!section) return;
          const prods = [...section.products];
          const idx = prods.findIndex((p) => p._id === item.id);
          if (idx <= 0) return;
          const temp = prods[idx]!;
          prods[idx] = prods[idx - 1]!;
          prods[idx - 1] = temp;
          await updateProductOrder({
            items: prods.map((p, i) => ({ id: p._id, menuOrder: i })),
          });
          reportSuccess(
            LIVE_REGION_MESSAGES.productMoved(item.name, idx),
          );
        }
      } catch {
        toast.error("Error al reordenar");
      }
    },
    [canvasSections, updateCategoryOrder, updateProductOrder, reportSuccess],
  );

  const handleMoveDown = useCallback(
    async (item: MenuBuilderItem) => {
      if (!item.menuVisible) return;
      try {
        if (item.type === "category") {
          const cats = canvasSections.map((s) => s.category);
          const idx = cats.findIndex((c) => c._id === item.id);
          if (idx < 0 || idx >= cats.length - 1) return;
          const newOrder = cats.map((c, i) => ({
            id: c._id,
            menuOrder:
              i === idx + 1
                ? cats[idx]!.menuOrder ?? 0
                : i === idx
                  ? cats[idx + 1]!.menuOrder ?? 0
                  : c.menuOrder ?? i,
          }));
          newOrder.sort((a, b) => a.menuOrder - b.menuOrder);
          await updateCategoryOrder({
            items: newOrder.map((n, i) => ({ id: n.id, menuOrder: i })),
          });
          reportSuccess(
            LIVE_REGION_MESSAGES.categoryMoved(item.name, idx + 2),
          );
        } else {
          const section = canvasSections.find((s) =>
            s.products.some((p) => p._id === item.id),
          );
          if (!section) return;
          const prods = [...section.products];
          const idx = prods.findIndex((p) => p._id === item.id);
          if (idx < 0 || idx >= prods.length - 1) return;
          const temp = prods[idx]!;
          prods[idx] = prods[idx + 1]!;
          prods[idx + 1] = temp;
          await updateProductOrder({
            items: prods.map((p, i) => ({ id: p._id, menuOrder: i })),
          });
          reportSuccess(
            LIVE_REGION_MESSAGES.productMoved(item.name, idx + 2),
          );
        }
      } catch {
        toast.error("Error al reordenar");
      }
    },
    [canvasSections, updateCategoryOrder, updateProductOrder, reportSuccess],
  );

  return {
    isLoading,
    vendor,
    paletteCategories,
    paletteProducts,
    drawerCategories,
    drawerProducts,
    canvasSections,
    paletteItems,
    drawerItems,
    canvasItems,
    categoryMap,
    handleToggleVisibility,
    handlePublishSingleProduct,
    handleMoveUp,
    handleMoveDown,
    liveMessage,
    reportSuccess,
  };
}
