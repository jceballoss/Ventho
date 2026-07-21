import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { buildPromotionResolver, type PromotionInfo } from "./promotions";
import {
  getProductOptionGroups,
  type OptionGroupWithOptions,
} from "./productOptions";

type MenuProduct = Doc<"products"> & {
  imageUrl: string | null;
  promotion: (PromotionInfo & { discountedPrice: number }) | null;
};

/**
 * Build the categories + products for a menu scoped to a specific branch.
 * Shared between getBySlug (principal branch path) and getByBranchSlug.
 */
async function buildBranchMenu(
  ctx: QueryCtx,
  vendor: Doc<"vendors">,
  branchId: Id<"branches">,
): Promise<{
  categories: Array<Doc<"categories"> & { products: MenuProduct[] }>;
  session: { active: boolean; startedAt?: number };
}> {
  const activeSession: Doc<"vendorSessions"> | null = await ctx.runQuery(
    api.sessions.getActive,
    { vendorId: vendor._id, branchId },
  );

  const session: { active: boolean; startedAt?: number } = {
    active: activeSession !== null,
    startedAt: activeSession?.startedAt,
  };

  if (!session.active) {
    return { categories: [], session };
  }

  const categories = await ctx.db
    .query("categories")
    .withIndex("byBranch", (q) => q.eq("branchId", branchId))
    .filter((q) => q.eq(q.field("menuVisible"), true))
    .collect();

  categories.sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

  const resolver = await buildPromotionResolver(ctx, vendor._id, Date.now(), branchId);

  const categoriesWithProducts = await Promise.all(
    categories.map(async (category) => {
      const products = await ctx.db
        .query("products")
        .withIndex("byBranchAndCategory", (q) =>
          q.eq("branchId", branchId).eq("categoryId", category._id),
        )
        .filter((q) => q.eq(q.field("menuVisible"), true))
        .collect();

      products.sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

      const productsWithImages: MenuProduct[] = await Promise.all(
        products.map(async (product) => {
          const imageUrl = product.imageStorageId
            ? await ctx.storage.getUrl(product.imageStorageId)
            : null;
          const applied = resolver.forProduct(product);
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { imageStorageId, ...rest } = product;
          return {
            ...rest,
            imageUrl,
            promotion: applied
              ? { ...applied.promotion, discountedPrice: applied.discountedPrice }
              : null,
          };
        }),
      );

      return {
        ...category,
        products: productsWithImages,
      };
    }),
  );

  // Hide categories with no visible products from the customer menu
  const nonEmptyCategories = categoriesWithProducts.filter(
    (category) => category.products.length > 0,
  );

  return { categories: nonEmptyCategories, session };
}

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (
    ctx,
    args,
  ): Promise<{
    vendor: Doc<"vendors"> & { logoUrl: string | null; coverUrl: string | null };
    categories: Array<
      Doc<"categories"> & {
        products: MenuProduct[];
      }
    >;
    session: { active: boolean; startedAt?: number };
  } | null> => {
    const vendor = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", args.slug))
      .unique();

    if (vendor === null) {
      return null;
    }

    // Resolve logoStorageId → logoUrl and coverStorageId → coverUrl
    const logoUrl = vendor.logoStorageId
      ? await ctx.storage.getUrl(vendor.logoStorageId)
      : null;
    const coverUrl = vendor.coverStorageId
      ? await ctx.storage.getUrl(vendor.coverStorageId)
      : null;

    // If vendor has branches, resolve the principal (or first active) branch
    const allBranches = await ctx.db
      .query("branches")
      .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
      .collect();
    const activeBranches = allBranches.filter((b) => b.active);
    const principalBranch =
      activeBranches.find((b) => b.slug === "principal") ?? activeBranches[0] ?? null;

    if (principalBranch !== null) {
      // Branch-aware path: use branch-scoped menu data
      const { categories, session } = await buildBranchMenu(ctx, vendor, principalBranch._id);
      return { vendor: { ...vendor, logoUrl, coverUrl }, categories, session };
    }

    // Legacy path: single-vendor mode (no branches)
    const activeSession: Doc<"vendorSessions"> | null =
      await ctx.runQuery(api.sessions.getActive, {
        vendorId: vendor._id,
      });

    const session: { active: boolean; startedAt?: number } = {
      active: activeSession !== null,
      startedAt: activeSession?.startedAt,
    };

    // If session is inactive, return empty categories
    if (!session.active) {
      return { vendor: { ...vendor, logoUrl, coverUrl }, categories: [], session };
    }

    const categories = await ctx.db
      .query("categories")
      .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
      .filter((q) => q.eq(q.field("menuVisible"), true))
      .collect();

    // Sort categories by menuOrder
    categories.sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

    // Resolve active promotions once for the whole menu
    const resolver = await buildPromotionResolver(ctx, vendor._id, Date.now());

    // Fetch products for each category
    const categoriesWithProducts = await Promise.all(
      categories.map(async (category) => {
        const products = await ctx.db
          .query("products")
          .withIndex("byVendorAndCategory", (q) =>
            q.eq("vendorId", vendor._id).eq("categoryId", category._id),
          )
          .filter((q) => q.eq(q.field("menuVisible"), true))
          .collect();

        // Sort products by menuOrder
        products.sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

        // Resolve imageStorageId → imageUrl + applicable promotion per product
        const productsWithImages: MenuProduct[] = await Promise.all(
          products.map(async (product) => {
            const imageUrl = product.imageStorageId
              ? await ctx.storage.getUrl(product.imageStorageId)
              : null;
            const applied = resolver.forProduct(product);
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            const { imageStorageId, ...rest } = product;
            return {
              ...rest,
              imageUrl,
              promotion: applied
                ? { ...applied.promotion, discountedPrice: applied.discountedPrice }
                : null,
            };
          }),
        );

        return {
          ...category,
          products: productsWithImages,
        };
      }),
    );

    // Hide categories with no visible products from the customer menu
    const nonEmptyCategories = categoriesWithProducts.filter(
      (category) => category.products.length > 0,
    );

    return {
      vendor: { ...vendor, logoUrl, coverUrl },
      categories: nonEmptyCategories,
      session,
    };
  },
});

/**
 * Fetch the menu for a specific branch, identified by vendorSlug + branchSlug.
 * Returns null when either the vendor or branch is not found.
 */
export const getByBranchSlug = query({
  args: {
    vendorSlug: v.string(),
    branchSlug: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    vendor: Doc<"vendors"> & { logoUrl: string | null; coverUrl: string | null };
    branch: Doc<"branches"> & { logoUrl: string | null; coverUrl: string | null };
    categories: Array<Doc<"categories"> & { products: MenuProduct[] }>;
    session: { active: boolean; startedAt?: number };
  } | null> => {
    const vendor = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", args.vendorSlug))
      .unique();

    if (vendor === null) return null;

    const branch = await ctx.db
      .query("branches")
      .withIndex("byVendorAndSlug", (q) =>
        q.eq("vendorId", vendor._id).eq("slug", args.branchSlug),
      )
      .unique();

    if (branch === null || !branch.active) return null;

    const vendorLogoUrl = vendor.logoStorageId
      ? await ctx.storage.getUrl(vendor.logoStorageId)
      : null;
    const vendorCoverUrl = vendor.coverStorageId
      ? await ctx.storage.getUrl(vendor.coverStorageId)
      : null;
    const branchLogoUrl = branch.logoStorageId
      ? await ctx.storage.getUrl(branch.logoStorageId)
      : null;
    const branchCoverUrl = branch.coverStorageId
      ? await ctx.storage.getUrl(branch.coverStorageId)
      : null;

    const { categories, session } = await buildBranchMenu(ctx, vendor, branch._id);

    return {
      vendor: { ...vendor, logoUrl: vendorLogoUrl, coverUrl: vendorCoverUrl },
      branch: { ...branch, logoUrl: branchLogoUrl, coverUrl: branchCoverUrl },
      categories,
      session,
    };
  },
});

export const getProduct = query({
  args: { productId: v.id("products") },
  handler: async (
    ctx,
    args,
  ): Promise<{
    product: MenuProduct;
    optionGroups: OptionGroupWithOptions[];
    vendor: { _id: Id<"vendors">; slug: string; name: string };
    sessionActive: boolean;
  } | null> => {
    const product = await ctx.db.get(args.productId);
    if (product === null || !product.menuVisible) {
      return null;
    }

    const vendor = await ctx.db.get(product.vendorId);
    if (vendor === null) {
      return null;
    }

    const activeSession: Doc<"vendorSessions"> | null = await ctx.runQuery(
      api.sessions.getActive,
      { vendorId: vendor._id, branchId: product.branchId },
    );

    const imageUrl = product.imageStorageId
      ? await ctx.storage.getUrl(product.imageStorageId)
      : null;

    const resolver = await buildPromotionResolver(
      ctx,
      vendor._id,
      Date.now(),
      product.branchId,
    );
    const applied = resolver.forProduct(product);

    const optionGroups = await getProductOptionGroups(ctx, product._id);

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { imageStorageId, ...rest } = product;

    return {
      product: {
        ...rest,
        imageUrl,
        promotion: applied
          ? { ...applied.promotion, discountedPrice: applied.discountedPrice }
          : null,
      },
      optionGroups,
      vendor: { _id: vendor._id, slug: vendor.slug, name: vendor.name },
      sessionActive: activeSession !== null,
    };
  },
});

export const searchProducts = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    query: v.string(),
  },
  handler: async (ctx, args) => {
    // Session check — return empty if inactive
    const activeSession = await ctx.runQuery(api.sessions.getActive, {
      vendorId: args.vendorId,
      branchId: args.branchId,
    });

    if (activeSession === null) {
      return { products: [] };
    }

    // Trim query — return empty if whitespace-only
    const trimmed = args.query.trim();
    if (trimmed.length === 0) {
      return { products: [] };
    }

    // Search via search_name index + post-filter menuVisible + cap at 50
    const results =
      args.branchId !== undefined
        ? await ctx.db
            .query("products")
            .withSearchIndex("search_name", (q) =>
              q.search("name", trimmed).eq("branchId", args.branchId),
            )
            .filter((q) => q.eq(q.field("menuVisible"), true))
            .take(50)
        : await ctx.db
            .query("products")
            .withSearchIndex("search_name", (q) =>
              q.search("name", trimmed).eq("vendorId", args.vendorId),
            )
            .filter((q) => q.eq(q.field("menuVisible"), true))
            .take(50);

    // Resolve active promotions for the vendor/branch
    const resolver = await buildPromotionResolver(
      ctx,
      args.vendorId,
      Date.now(),
      args.branchId,
    );

    // Collect distinct category IDs
    const categoryIds = [...new Set(results.map((p) => p.categoryId))];

    // Batch-resolve category names in a single pass (one get per ID)
    const categoryMap = new Map<string, string>();
    await Promise.all(
      categoryIds.map(async (id) => {
        const category = await ctx.db.get(id);
        if (category !== null) {
          categoryMap.set(id, category.name);
        }
      }),
    );

    // Resolve image URLs + category names + promotions, strip imageStorageId
    const products = await Promise.all(
      results.map(async (product) => {
        const imageUrl = product.imageStorageId
          ? await ctx.storage.getUrl(product.imageStorageId)
          : null;
        const applied = resolver.forProduct(product);
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { imageStorageId, ...rest } = product;
        return {
          ...rest,
          imageUrl,
          categoryName: categoryMap.get(product.categoryId) ?? "Sin categoría",
          promotion: applied
            ? { ...applied.promotion, discountedPrice: applied.discountedPrice }
            : null,
        };
      }),
    );

    return { products };
  },
});
