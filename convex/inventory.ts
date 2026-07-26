import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { requirePermission } from "./authHelpers";

// --- Insumos (ingredients) ---

export const listIngredients = query({
  args: { vendorId: v.id("vendors"), branchId: v.optional(v.id("branches")) },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "stock.manage");
    const rows = await ctx.db
      .query("ingredients")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
    return rows
      .filter((r) => r.active && (args.branchId === undefined || r.branchId === undefined || r.branchId === args.branchId))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const createIngredient = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    unit: v.string(),
    currentQuantity: v.number(),
    lowStockThreshold: v.optional(v.number()),
    costPerUnit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "stock.manage");
    if (!args.name.trim()) throw new Error("El nombre es obligatorio");
    return await ctx.db.insert("ingredients", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      name: args.name.trim(),
      unit: args.unit.trim() || "un",
      currentQuantity: args.currentQuantity,
      lowStockThreshold: args.lowStockThreshold,
      costPerUnit: args.costPerUnit,
      active: true,
    });
  },
});

export const updateIngredient = mutation({
  args: {
    ingredientId: v.id("ingredients"),
    name: v.optional(v.string()),
    unit: v.optional(v.string()),
    lowStockThreshold: v.optional(v.union(v.number(), v.null())),
    costPerUnit: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const ing = await ctx.db.get(args.ingredientId);
    if (ing === null) throw new Error("Insumo no encontrado");
    await requirePermission(ctx, ing.vendorId, "stock.manage");
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.unit !== undefined) patch.unit = args.unit.trim() || "un";
    if (args.lowStockThreshold !== undefined)
      patch.lowStockThreshold = args.lowStockThreshold ?? undefined;
    if (args.costPerUnit !== undefined)
      patch.costPerUnit = args.costPerUnit ?? undefined;
    await ctx.db.patch(args.ingredientId, patch);
  },
});

export const deactivateIngredient = mutation({
  args: { ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const ing = await ctx.db.get(args.ingredientId);
    if (ing === null) throw new Error("Insumo no encontrado");
    await requirePermission(ctx, ing.vendorId, "stock.manage");
    await ctx.db.patch(args.ingredientId, { active: false });
  },
});

// --- Movimientos (compras, mermas, ajustes) ---

export const recordMovement = mutation({
  args: {
    ingredientId: v.id("ingredients"),
    type: v.union(
      v.literal("purchase"),
      v.literal("waste"),
      v.literal("adjustment"),
    ),
    quantity: v.number(), // magnitud positiva; el signo se deriva del tipo
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ing = await ctx.db.get(args.ingredientId);
    if (ing === null) throw new Error("Insumo no encontrado");
    const { user } = await requirePermission(ctx, ing.vendorId, "stock.manage");

    const magnitude = Math.abs(args.quantity);
    // purchase suma; waste resta; adjustment usa el signo tal cual se envía.
    const delta =
      args.type === "purchase"
        ? magnitude
        : args.type === "waste"
          ? -magnitude
          : args.quantity;

    await ctx.db.patch(args.ingredientId, {
      currentQuantity: ing.currentQuantity + delta,
    });
    await ctx.db.insert("inventoryMovements", {
      vendorId: ing.vendorId,
      branchId: ing.branchId,
      ingredientId: args.ingredientId,
      type: args.type,
      quantity: delta,
      reason: args.reason,
      createdBy: user._id,
      createdAt: Date.now(),
    });
  },
});

export const listMovements = query({
  args: { ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const ing = await ctx.db.get(args.ingredientId);
    if (ing === null) return [];
    await requirePermission(ctx, ing.vendorId, "stock.manage");
    const rows = await ctx.db
      .query("inventoryMovements")
      .withIndex("byIngredient", (q) => q.eq("ingredientId", args.ingredientId))
      .collect();
    return rows.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100);
  },
});

// --- Receta (BOM) por producto ---

export const getRecipe = query({
  args: { productId: v.id("products") },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (product === null) return [];
    await requirePermission(ctx, product.vendorId, "stock.manage");
    const lines = await ctx.db
      .query("productIngredients")
      .withIndex("byProduct", (q) => q.eq("productId", args.productId))
      .collect();
    return await Promise.all(
      lines.map(async (line) => {
        const ing = await ctx.db.get(line.ingredientId);
        return {
          _id: line._id,
          ingredientId: line.ingredientId,
          ingredientName: ing?.name ?? "—",
          unit: ing?.unit ?? "",
          quantity: line.quantity,
        };
      }),
    );
  },
});

export const setRecipe = mutation({
  args: {
    productId: v.id("products"),
    lines: v.array(
      v.object({
        ingredientId: v.id("ingredients"),
        quantity: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (product === null) throw new Error("Producto no encontrado");
    await requirePermission(ctx, product.vendorId, "stock.manage");

    // Reemplazar la receta completa.
    const existing = await ctx.db
      .query("productIngredients")
      .withIndex("byProduct", (q) => q.eq("productId", args.productId))
      .collect();
    for (const line of existing) {
      await ctx.db.delete(line._id);
    }
    for (const line of args.lines) {
      if (line.quantity <= 0) continue;
      await ctx.db.insert("productIngredients", {
        vendorId: product.vendorId,
        productId: args.productId,
        ingredientId: line.ingredientId,
        quantity: line.quantity,
      });
    }
  },
});

// --- Proyección de stock vendible ---
// Para cada producto con receta: min(floor(insumo.stock / receta.qty)).
export const sellableProjection = query({
  args: { vendorId: v.id("vendors"), branchId: v.optional(v.id("branches")) },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "stock.manage");

    const ingredients = await ctx.db
      .query("ingredients")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
    const stockById = new Map<Id<"ingredients">, number>();
    ingredients.forEach((i) => stockById.set(i._id, i.currentQuantity));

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

    const result: {
      productId: Id<"products">;
      productName: string;
      projected: number | null;
      limiting: string | null;
    }[] = [];

    for (const product of products) {
      const bom = await ctx.db
        .query("productIngredients")
        .withIndex("byProduct", (q) => q.eq("productId", product._id))
        .collect();
      if (bom.length === 0) {
        result.push({
          productId: product._id,
          productName: product.name,
          projected: null,
          limiting: null,
        });
        continue;
      }
      let projected = Infinity;
      let limiting: string | null = null;
      for (const line of bom) {
        const stock = stockById.get(line.ingredientId) ?? 0;
        const canMake = line.quantity > 0 ? Math.floor(stock / line.quantity) : 0;
        if (canMake < projected) {
          projected = canMake;
          const ing = ingredients.find((i) => i._id === line.ingredientId);
          limiting = ing?.name ?? null;
        }
      }
      result.push({
        productId: product._id,
        productName: product.name,
        projected: projected === Infinity ? null : projected,
        limiting,
      });
    }
    return result.sort((a, b) => {
      const pa = a.projected ?? Infinity;
      const pb = b.projected ?? Infinity;
      return pa - pb;
    });
  },
});
