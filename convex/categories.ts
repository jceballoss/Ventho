import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireBranchAccess } from "./authHelpers";

export const create = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    sortOrder: v.number(),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "menu.manage");
      effectiveVendorId = branch.vendorId;
    }

    return await ctx.db.insert("categories", {
      vendorId: effectiveVendorId,
      branchId: args.branchId,
      name: args.name,
      sortOrder: args.sortOrder,
      active: true,
      menuVisible: false,
      menuOrder: args.sortOrder,
    });
  },
});

export const update = mutation({
  args: {
    categoryId: v.id("categories"),
    name: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { categoryId, ...updates } = args;
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value;
      }
    }
    await ctx.db.patch(categoryId, patch);
  },
});

export const remove = mutation({
  args: { categoryId: v.id("categories") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.categoryId);
  },
});

export const listByVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    if (args.branchId !== undefined) {
      return await ctx.db
        .query("categories")
        .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
        .collect();
    }
    return await ctx.db
      .query("categories")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
  },
});

export const setMenuVisible = mutation({
  args: {
    id: v.id("categories"),
    menuVisible: v.boolean(),
  },
  handler: async (ctx, args) => {
    const category = await ctx.db.get(args.id);
    if (!category) return;

    if (args.menuVisible) {
      // Auto-assign menuOrder to end of visible list for this branch or vendor
      const visible =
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

      const maxOrder = visible.reduce(
        (max, c) => Math.max(max, c.menuOrder ?? 0),
        -1,
      );
      await ctx.db.patch(args.id, {
        menuVisible: true,
        menuOrder: maxOrder + 1,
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
        id: v.id("categories"),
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
