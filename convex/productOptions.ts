import { query } from "./_generated/server";
import { v } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

// --- Shared validators -----------------------------------------------------

// Client-side representation of a single option within a group.
export const optionInputValidator = v.object({
  name: v.string(),
  priceDelta: v.number(),
  available: v.boolean(),
});

// Client-side representation of an option group (with its options nested).
// Used by products.create / products.update to persist product + options in a
// single transaction.
export const optionGroupInputValidator = v.object({
  name: v.string(),
  selectionType: v.union(v.literal("single"), v.literal("multi")),
  required: v.boolean(),
  minSelect: v.optional(v.number()),
  maxSelect: v.optional(v.number()),
  options: v.array(optionInputValidator),
});

export type OptionInput = {
  name: string;
  priceDelta: number;
  available: boolean;
};

export type OptionGroupInput = {
  name: string;
  selectionType: "single" | "multi";
  required: boolean;
  minSelect?: number;
  maxSelect?: number;
  options: OptionInput[];
};

// Shape returned to the client (group with its resolved options).
export type OptionGroupWithOptions = Doc<"optionGroups"> & {
  options: Doc<"options">[];
};

// --- Helpers ---------------------------------------------------------------

// Delete every option group + option belonging to a product. Used before a
// full re-sync and when a product is removed.
export async function deleteProductOptions(
  ctx: MutationCtx,
  productId: Id<"products">,
): Promise<void> {
  const options = await ctx.db
    .query("options")
    .withIndex("byProduct", (q) => q.eq("productId", productId))
    .collect();
  for (const option of options) {
    await ctx.db.delete(option._id);
  }

  const groups = await ctx.db
    .query("optionGroups")
    .withIndex("byProduct", (q) => q.eq("productId", productId))
    .collect();
  for (const group of groups) {
    await ctx.db.delete(group._id);
  }
}

// Full re-sync: wipe existing groups/options for the product and re-insert
// from the client input. Simple and safe for the modest sizes involved.
export async function syncProductOptions(
  ctx: MutationCtx,
  args: {
    productId: Id<"products">;
    vendorId: Id<"vendors">;
    branchId?: Id<"branches">;
    groups: OptionGroupInput[];
  },
): Promise<void> {
  await deleteProductOptions(ctx, args.productId);

  for (let gi = 0; gi < args.groups.length; gi++) {
    const group = args.groups[gi];
    const isMulti = group.selectionType === "multi";
    const groupId = await ctx.db.insert("optionGroups", {
      productId: args.productId,
      vendorId: args.vendorId,
      branchId: args.branchId,
      name: group.name.trim(),
      selectionType: group.selectionType,
      required: group.required,
      // min/max only meaningful for multi-select groups.
      minSelect: isMulti ? group.minSelect : undefined,
      maxSelect: isMulti ? group.maxSelect : undefined,
      sortOrder: gi,
    });

    for (let oi = 0; oi < group.options.length; oi++) {
      const option = group.options[oi];
      await ctx.db.insert("options", {
        groupId,
        productId: args.productId,
        vendorId: args.vendorId,
        branchId: args.branchId,
        name: option.name.trim(),
        priceDelta: option.priceDelta,
        available: option.available,
        sortOrder: oi,
      });
    }
  }
}

// Fetch groups + their options for a product, ordered by sortOrder.
export async function getProductOptionGroups(
  ctx: QueryCtx,
  productId: Id<"products">,
): Promise<OptionGroupWithOptions[]> {
  const groups = await ctx.db
    .query("optionGroups")
    .withIndex("byProduct", (q) => q.eq("productId", productId))
    .collect();
  groups.sort((a, b) => a.sortOrder - b.sortOrder);

  return await Promise.all(
    groups.map(async (group) => {
      const options = await ctx.db
        .query("options")
        .withIndex("byGroup", (q) => q.eq("groupId", group._id))
        .collect();
      options.sort((a, b) => a.sortOrder - b.sortOrder);
      return { ...group, options };
    }),
  );
}

// --- Public query ----------------------------------------------------------

// Used by the dashboard editor to hydrate an existing product's options.
export const getForProduct = query({
  args: { productId: v.id("products") },
  handler: async (ctx, args): Promise<OptionGroupWithOptions[]> => {
    return await getProductOptionGroups(ctx, args.productId);
  },
});
