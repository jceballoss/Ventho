import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import {
  optionGroupInputValidator,
  syncProductOptions,
  deleteProductOptions,
} from "./productOptions";

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    categoryId: v.id("categories"),
    name: v.string(),
    price: v.number(),
    description: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    available: v.boolean(),
    stockEnabled: v.boolean(),
    currentStock: v.optional(v.number()),
    preparationTimeMinutes: v.optional(v.number()),
    sortOrder: v.number(),
    optionGroups: v.optional(v.array(optionGroupInputValidator)),
  },
  handler: async (ctx, args) => {
    const { optionGroups, ...productFields } = args;
    const productId = await ctx.db.insert("products", {
      ...productFields,
      menuVisible: false,
      menuOrder: args.sortOrder,
    });

    if (optionGroups && optionGroups.length > 0) {
      await syncProductOptions(ctx, {
        productId,
        vendorId: args.vendorId,
        branchId: args.branchId,
        groups: optionGroups,
      });
    }

    return productId;
  },
});

export const update = mutation({
  args: {
    productId: v.id("products"),
    name: v.optional(v.string()),
    categoryId: v.optional(v.id("categories")),
    price: v.optional(v.number()),
    description: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    available: v.optional(v.boolean()),
    stockEnabled: v.optional(v.boolean()),
    currentStock: v.optional(v.number()),
    preparationTimeMinutes: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
    // When provided, the product's option groups are fully re-synced to this
    // list (pass [] to clear all options). When omitted, options are left as-is.
    optionGroups: v.optional(v.array(optionGroupInputValidator)),
  },
  handler: async (ctx, args) => {
    const { productId, optionGroups, ...updates } = args;
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value;
      }
    }
    await ctx.db.patch(productId, patch);

    if (optionGroups !== undefined) {
      const product = await ctx.db.get(productId);
      if (product !== null) {
        await syncProductOptions(ctx, {
          productId,
          vendorId: product.vendorId,
          branchId: product.branchId,
          groups: optionGroups,
        });
      }
    }
  },
});

export const remove = mutation({
  args: { productId: v.id("products") },
  handler: async (ctx, args) => {
    await deleteProductOptions(ctx, args.productId);
    await ctx.db.delete(args.productId);
  },
});

export const toggleAvailability = mutation({
  args: {
    productId: v.id("products"),
    available: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.productId, { available: args.available });
  },
});

export const getById = query({
  args: { productId: v.id("products") },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product) return null;
    return {
      ...product,
      imageUrl: product.imageStorageId
        ? await ctx.storage.getUrl(product.imageStorageId)
        : null,
    };
  },
});

export const listByVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const products =
      args.branchId !== undefined
        ? await ctx.db
            .query("products")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
            .collect()
        : await ctx.db
            .query("products")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .collect();

    return await Promise.all(
      products.map(async (product) => ({
        ...product,
        imageUrl: product.imageStorageId
          ? await ctx.storage.getUrl(product.imageStorageId)
          : null,
      })),
    );
  },
});

export const searchByVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    searchQuery: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const { vendorId, branchId, searchQuery, paginationOpts } = args;

    let result;
    if (searchQuery && searchQuery.trim().length > 0) {
      if (branchId !== undefined) {
        result = await ctx.db
          .query("products")
          .withSearchIndex("search_name", (q) =>
            q.search("name", searchQuery).eq("branchId", branchId),
          )
          .paginate(paginationOpts);
      } else {
        result = await ctx.db
          .query("products")
          .withSearchIndex("search_name", (q) =>
            q.search("name", searchQuery).eq("vendorId", vendorId),
          )
          .paginate(paginationOpts);
      }
    } else if (branchId !== undefined) {
      result = await ctx.db
        .query("products")
        .withIndex("byBranch", (q) => q.eq("branchId", branchId))
        .order("desc")
        .paginate(paginationOpts);
    } else {
      result = await ctx.db
        .query("products")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
        .order("desc")
        .paginate(paginationOpts);
    }

    // Resolve image URLs for each product in the page
    const pageWithUrls = await Promise.all(
      result.page.map(async (product) => ({
        ...product,
        imageUrl: product.imageStorageId
          ? await ctx.storage.getUrl(product.imageStorageId)
          : null,
      })),
    );

    return {
      page: pageWithUrls,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const getByCategory = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    categoryId: v.id("categories"),
  },
  handler: async (ctx, args) => {
    if (args.branchId !== undefined) {
      return await ctx.db
        .query("products")
        .withIndex("byBranchAndCategory", (q) =>
          q.eq("branchId", args.branchId).eq("categoryId", args.categoryId),
        )
        .collect();
    }
    return await ctx.db
      .query("products")
      .withIndex("byVendorAndCategory", (q) =>
        q.eq("vendorId", args.vendorId).eq("categoryId", args.categoryId),
      )
      .collect();
  },
});

export const setMenuVisible = mutation({
  args: {
    id: v.id("products"),
    menuVisible: v.boolean(),
    categoryId: v.optional(v.id("categories")),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.id);
    if (!product) return;

    if (args.menuVisible) {
      const targetCategoryId = args.categoryId ?? product.categoryId;

      // Auto-assign menuOrder to end of visible products in target category
      const visible =
        product.branchId !== undefined
          ? await ctx.db
              .query("products")
              .withIndex("byBranchAndCategory", (q) =>
                q.eq("branchId", product.branchId).eq("categoryId", targetCategoryId),
              )
              .filter((q) => q.eq(q.field("menuVisible"), true))
              .collect()
          : await ctx.db
              .query("products")
              .withIndex("byVendorAndCategory", (q) =>
                q.eq("vendorId", product.vendorId).eq("categoryId", targetCategoryId),
              )
              .filter((q) => q.eq(q.field("menuVisible"), true))
              .collect();

      const maxOrder = visible.reduce(
        (max, p) => Math.max(max, p.menuOrder ?? 0),
        -1,
      );
      await ctx.db.patch(args.id, {
        menuVisible: true,
        menuOrder: maxOrder + 1,
        ...(args.categoryId ? { categoryId: args.categoryId } : {}),
      });
    } else {
      await ctx.db.patch(args.id, { menuVisible: false });
    }
  },
});

export const updateMenuOrder = mutation({
  args: {
    items: v.array(
      v.object({
        id: v.id("products"),
        menuOrder: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    for (const item of args.items) {
      await ctx.db.patch(item.id, { menuOrder: item.menuOrder });
    }
  },
});

export const moveToCategory = mutation({
  args: {
    productId: v.id("products"),
    targetCategoryId: v.id("categories"),
    menuOrder: v.number(),
    menuVisible: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.productId, {
      categoryId: args.targetCategoryId,
      menuOrder: args.menuOrder,
      menuVisible: args.menuVisible,
    });
  },
});

/** Publish one product to the customer menu from a hidden category. */
export const publishSingleToMenu = mutation({
  args: {
    productId: v.id("products"),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product) return;

    const category = await ctx.db.get(product.categoryId);
    if (!category) return;

    if (!category.menuVisible) {
      const visibleCategories =
        category.branchId !== undefined
          ? await ctx.db
              .query("categories")
              .withIndex("byBranch", (q) => q.eq("branchId", category.branchId))
              .filter((q) => q.eq(q.field("menuVisible"), true))
              .collect()
          : await ctx.db
              .query("categories")
              .withIndex("byVendor", (q) => q.eq("vendorId", category.vendorId))
              .filter((q) => q.eq(q.field("menuVisible"), true))
              .collect();

      const maxCategoryOrder = visibleCategories.reduce(
        (max, c) => Math.max(max, c.menuOrder ?? 0),
        -1,
      );

      await ctx.db.patch(category._id, {
        menuVisible: true,
        menuOrder: maxCategoryOrder + 1,
      });
    }

    const siblings =
      product.branchId !== undefined
        ? await ctx.db
            .query("products")
            .withIndex("byBranchAndCategory", (q) =>
              q.eq("branchId", product.branchId).eq("categoryId", product.categoryId),
            )
            .collect()
        : await ctx.db
            .query("products")
            .withIndex("byVendorAndCategory", (q) =>
              q.eq("vendorId", product.vendorId).eq("categoryId", product.categoryId),
            )
            .collect();

    for (const sibling of siblings) {
      await ctx.db.patch(sibling._id, {
        menuVisible: sibling._id === product._id,
        menuOrder: sibling._id === product._id ? 0 : sibling.menuOrder,
      });
    }
  },
});
