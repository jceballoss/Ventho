import { query, mutation } from "./_generated/server";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { requirePermission, requireBranchAccess } from "./authHelpers";

// ---------------------------------------------------------------------------
// Price helpers (shared with menu.ts and orders.ts)
// ---------------------------------------------------------------------------

export type PromotionInfo = {
  promotionId: Id<"promotions">;
  name: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
};

/**
 * Compute the discounted price for a base price given a discount config.
 * Result is clamped to >= 0 and rounded to an integer (menu prices are
 * displayed without decimals).
 */
export function computeDiscountedPrice(
  price: number,
  discountType: "percentage" | "fixed",
  discountValue: number,
): number {
  if (discountType === "percentage") {
    const pct = Math.min(Math.max(discountValue, 0), 100);
    return Math.max(0, Math.round(price * (1 - pct / 100)));
  }
  return Math.max(0, Math.round(price - discountValue));
}

export type PromotionResolver = {
  forProduct: (
    product: Doc<"products">,
  ) => { promotion: PromotionInfo; discountedPrice: number } | null;
};

/**
 * Build an in-memory resolver that maps a product to its single applicable
 * active promotion (direct target wins over category target — though the
 * business rule guarantees a product is only ever covered by one promotion).
 *
 * Only promotions that are `active` and within their [startsAt, endsAt] window
 * at `now` are considered. When branchId is provided, resolves only promotions
 * scoped to that branch via the byBranch index.
 */
export async function buildPromotionResolver(
  ctx: QueryCtx,
  vendorId: Id<"vendors">,
  now: number,
  branchId?: Id<"branches">,
): Promise<PromotionResolver> {
  const promotions =
    branchId !== undefined
      ? await ctx.db
          .query("promotions")
          .withIndex("byBranch", (q) => q.eq("branchId", branchId))
          .collect()
      : await ctx.db
          .query("promotions")
          .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
          .collect();

  const activeById = new Map<Id<"promotions">, Doc<"promotions">>();
  for (const promo of promotions) {
    const inWindow =
      promo.active &&
      promo.startsAt <= now &&
      (promo.endsAt === undefined || promo.endsAt >= now);
    if (inWindow) activeById.set(promo._id, promo);
  }

  const productPromo = new Map<Id<"products">, Id<"promotions">>();
  const categoryPromo = new Map<Id<"categories">, Id<"promotions">>();

  if (activeById.size > 0) {
    const targets =
      branchId !== undefined
        ? await ctx.db
            .query("promotionTargets")
            .withIndex("byBranch", (q) => q.eq("branchId", branchId))
            .collect()
        : await ctx.db
            .query("promotionTargets")
            .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
            .collect();

    for (const t of targets) {
      if (!activeById.has(t.promotionId)) continue;
      if (t.targetType === "product" && t.productId) {
        productPromo.set(t.productId, t.promotionId);
      } else if (t.targetType === "category" && t.categoryId) {
        categoryPromo.set(t.categoryId, t.promotionId);
      }
    }
  }

  return {
    forProduct(product) {
      const promoId =
        productPromo.get(product._id) ?? categoryPromo.get(product.categoryId);
      if (!promoId) return null;
      const promo = activeById.get(promoId);
      if (!promo) return null;
      const discountedPrice = computeDiscountedPrice(
        product.price,
        promo.discountType,
        promo.discountValue,
      );
      // Ignore promotions that don't actually lower the price.
      if (discountedPrice >= product.price) return null;
      return {
        promotion: {
          promotionId: promo._id,
          name: promo.name,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
        },
        discountedPrice,
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateDiscount(
  discountType: "percentage" | "fixed",
  discountValue: number,
): void {
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new Error("El descuento debe ser mayor a cero");
  }
  if (discountType === "percentage" && discountValue > 100) {
    throw new Error("El porcentaje no puede superar 100%");
  }
}

function validateWindow(startsAt: number, endsAt: number | undefined): void {
  if (!Number.isFinite(startsAt)) {
    throw new Error("Fecha de inicio inválida");
  }
  if (endsAt !== undefined) {
    if (!Number.isFinite(endsAt)) {
      throw new Error("Fecha de fin inválida");
    }
    if (endsAt <= startsAt) {
      throw new Error("La fecha de fin debe ser posterior al inicio");
    }
  }
}

/**
 * Enforce the "one promotion per product" rule. A product is considered taken
 * if it (or its category) is targeted by ANY other promotion of the vendor/branch.
 * Throws a descriptive error if any selected target is already in use.
 */
async function assertTargetsAvailable(
  ctx: QueryCtx,
  vendorId: Id<"vendors">,
  productIds: Id<"products">[],
  categoryIds: Id<"categories">[],
  excludePromotionId: Id<"promotions"> | undefined,
  branchId?: Id<"branches">,
): Promise<void> {
  const existing =
    branchId !== undefined
      ? await ctx.db
          .query("promotionTargets")
          .withIndex("byBranch", (q) => q.eq("branchId", branchId))
          .collect()
      : await ctx.db
          .query("promotionTargets")
          .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
          .collect();

  const others = existing.filter(
    (t) => t.promotionId !== excludePromotionId,
  );

  const takenProductIds = new Set<Id<"products">>();
  const takenCategoryIds = new Set<Id<"categories">>();
  const takenProductTargets: Id<"products">[] = [];
  for (const t of others) {
    if (t.targetType === "product" && t.productId) {
      takenProductIds.add(t.productId);
      takenProductTargets.push(t.productId);
    } else if (t.targetType === "category" && t.categoryId) {
      takenCategoryIds.add(t.categoryId);
    }
  }

  // Resolve category of every product already targeted directly, so we can
  // detect "category selected, but one of its products is already promoted".
  const takenProductCategory = new Map<Id<"categories">, true>();
  for (const productId of takenProductTargets) {
    const product = await ctx.db.get(productId);
    if (product) takenProductCategory.set(product.categoryId, true);
  }

  for (const productId of productIds) {
    if (takenProductIds.has(productId)) {
      const product = await ctx.db.get(productId);
      throw new Error(
        `El producto "${product?.name ?? "seleccionado"}" ya tiene una promoción asignada`,
      );
    }
    const product = await ctx.db.get(productId);
    if (product && takenCategoryIds.has(product.categoryId)) {
      throw new Error(
        `La categoría del producto "${product.name}" ya tiene una promoción asignada`,
      );
    }
  }

  for (const categoryId of categoryIds) {
    if (takenCategoryIds.has(categoryId)) {
      const category = await ctx.db.get(categoryId);
      throw new Error(
        `La categoría "${category?.name ?? "seleccionada"}" ya tiene una promoción asignada`,
      );
    }
    if (takenProductCategory.has(categoryId)) {
      const category = await ctx.db.get(categoryId);
      throw new Error(
        `La categoría "${category?.name ?? "seleccionada"}" tiene productos con una promoción asignada`,
      );
    }
  }
}

async function replaceTargets(
  ctx: MutationCtx,
  promotionId: Id<"promotions">,
  vendorId: Id<"vendors">,
  productIds: Id<"products">[],
  categoryIds: Id<"categories">[],
  branchId?: Id<"branches">,
): Promise<void> {
  const existing = await ctx.db
    .query("promotionTargets")
    .withIndex("byPromotion", (q) => q.eq("promotionId", promotionId))
    .collect();
  for (const t of existing) {
    await ctx.db.delete(t._id);
  }
  for (const productId of productIds) {
    await ctx.db.insert("promotionTargets", {
      promotionId,
      vendorId,
      branchId,
      targetType: "product" as const,
      productId,
    });
  }
  for (const categoryId of categoryIds) {
    await ctx.db.insert("promotionTargets", {
      promotionId,
      vendorId,
      branchId,
      targetType: "category" as const,
      categoryId,
    });
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

type PromotionStatus = "live" | "scheduled" | "expired" | "paused";

function promotionStatus(promo: Doc<"promotions">, now: number): PromotionStatus {
  if (!promo.active) return "paused";
  if (promo.startsAt > now) return "scheduled";
  if (promo.endsAt !== undefined && promo.endsAt < now) return "expired";
  return "live";
}

export const listByVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const promotions =
      args.branchId !== undefined
        ? await ctx.db
            .query("promotions")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
            .order("desc")
            .collect()
        : await ctx.db
            .query("promotions")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .order("desc")
            .collect();

    const now = Date.now();

    return await Promise.all(
      promotions.map(async (promo) => {
        const targets = await ctx.db
          .query("promotionTargets")
          .withIndex("byPromotion", (q) => q.eq("promotionId", promo._id))
          .collect();

        const targetLabels = await Promise.all(
          targets.map(async (t) => {
            if (t.targetType === "product" && t.productId) {
              const product = await ctx.db.get(t.productId);
              return {
                type: "product" as const,
                id: t.productId as string,
                name: product?.name ?? "Producto eliminado",
              };
            }
            if (t.targetType === "category" && t.categoryId) {
              const category = await ctx.db.get(t.categoryId);
              return {
                type: "category" as const,
                id: t.categoryId as string,
                name: category?.name ?? "Categoría eliminada",
              };
            }
            return null;
          }),
        );

        return {
          ...promo,
          status: promotionStatus(promo, now),
          targets: targetLabels.filter(
            (t): t is NonNullable<typeof t> => t !== null,
          ),
        };
      }),
    );
  },
});

export const getById = query({
  args: { promotionId: v.id("promotions") },
  handler: async (ctx, args) => {
    const promo = await ctx.db.get(args.promotionId);
    if (!promo) return null;
    const targets = await ctx.db
      .query("promotionTargets")
      .withIndex("byPromotion", (q) => q.eq("promotionId", promo._id))
      .collect();
    return {
      ...promo,
      productIds: targets
        .filter((t) => t.targetType === "product" && t.productId)
        .map((t) => t.productId as Id<"products">),
      categoryIds: targets
        .filter((t) => t.targetType === "category" && t.categoryId)
        .map((t) => t.categoryId as Id<"categories">),
    };
  },
});

/**
 * Returns the products and categories already covered by some promotion, so the
 * form can disable them. When `excludePromotionId` is provided (editing), that
 * promotion's own targets are not counted as taken.
 */
export const getTakenTargets = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    excludePromotionId: v.optional(v.id("promotions")),
  },
  handler: async (ctx, args) => {
    const targets =
      args.branchId !== undefined
        ? await ctx.db
            .query("promotionTargets")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
            .collect()
        : await ctx.db
            .query("promotionTargets")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .collect();

    const productIds = new Set<string>();
    const categoryIds = new Set<string>();
    for (const t of targets) {
      if (t.promotionId === args.excludePromotionId) continue;
      if (t.targetType === "product" && t.productId) {
        productIds.add(t.productId);
      } else if (t.targetType === "category" && t.categoryId) {
        categoryIds.add(t.categoryId);
      }
    }
    return {
      productIds: [...productIds],
      categoryIds: [...categoryIds],
    };
  },
});

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export const create = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(),
    startsAt: v.number(),
    endsAt: v.optional(v.number()),
    active: v.boolean(),
    productIds: v.array(v.id("products")),
    categoryIds: v.array(v.id("categories")),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "promotions.manage");
      effectiveVendorId = branch.vendorId;
    } else {
      await requirePermission(ctx, args.vendorId, "promotions.manage");
    }

    const name = args.name.trim();
    if (name.length === 0) throw new Error("El nombre es obligatorio");
    if (args.productIds.length === 0 && args.categoryIds.length === 0) {
      throw new Error("Selecciona al menos un producto o categoría");
    }
    validateDiscount(args.discountType, args.discountValue);
    validateWindow(args.startsAt, args.endsAt);
    await assertTargetsAvailable(
      ctx,
      effectiveVendorId,
      args.productIds,
      args.categoryIds,
      undefined,
      args.branchId,
    );

    const promotionId = await ctx.db.insert("promotions", {
      vendorId: effectiveVendorId,
      branchId: args.branchId,
      name,
      discountType: args.discountType,
      discountValue: args.discountValue,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      active: args.active,
    });

    await replaceTargets(
      ctx,
      promotionId,
      effectiveVendorId,
      args.productIds,
      args.categoryIds,
      args.branchId,
    );

    return promotionId;
  },
});

export const update = mutation({
  args: {
    promotionId: v.id("promotions"),
    name: v.string(),
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(),
    startsAt: v.number(),
    endsAt: v.optional(v.number()),
    active: v.boolean(),
    productIds: v.array(v.id("products")),
    categoryIds: v.array(v.id("categories")),
  },
  handler: async (ctx, args) => {
    const promo = await ctx.db.get(args.promotionId);
    if (!promo) throw new Error("Promoción no encontrada");

    if (promo.branchId !== undefined) {
      await requireBranchAccess(ctx, promo.branchId, "promotions.manage");
    } else {
      await requirePermission(ctx, promo.vendorId, "promotions.manage");
    }

    const name = args.name.trim();
    if (name.length === 0) throw new Error("El nombre es obligatorio");
    if (args.productIds.length === 0 && args.categoryIds.length === 0) {
      throw new Error("Selecciona al menos un producto o categoría");
    }
    validateDiscount(args.discountType, args.discountValue);
    validateWindow(args.startsAt, args.endsAt);
    await assertTargetsAvailable(
      ctx,
      promo.vendorId,
      args.productIds,
      args.categoryIds,
      args.promotionId,
      promo.branchId,
    );

    await ctx.db.patch(args.promotionId, {
      name,
      discountType: args.discountType,
      discountValue: args.discountValue,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      active: args.active,
    });

    await replaceTargets(
      ctx,
      args.promotionId,
      promo.vendorId,
      args.productIds,
      args.categoryIds,
      promo.branchId,
    );

    return null;
  },
});

export const setActive = mutation({
  args: {
    promotionId: v.id("promotions"),
    active: v.boolean(),
  },
  handler: async (ctx, args) => {
    const promo = await ctx.db.get(args.promotionId);
    if (!promo) throw new Error("Promoción no encontrada");

    if (promo.branchId !== undefined) {
      await requireBranchAccess(ctx, promo.branchId, "promotions.manage");
    } else {
      await requirePermission(ctx, promo.vendorId, "promotions.manage");
    }

    await ctx.db.patch(args.promotionId, { active: args.active });
    return null;
  },
});

export const remove = mutation({
  args: { promotionId: v.id("promotions") },
  handler: async (ctx, args) => {
    const promo = await ctx.db.get(args.promotionId);
    if (!promo) return null;

    if (promo.branchId !== undefined) {
      await requireBranchAccess(ctx, promo.branchId, "promotions.manage");
    } else {
      await requirePermission(ctx, promo.vendorId, "promotions.manage");
    }

    const targets = await ctx.db
      .query("promotionTargets")
      .withIndex("byPromotion", (q) => q.eq("promotionId", args.promotionId))
      .collect();
    for (const t of targets) {
      await ctx.db.delete(t._id);
    }
    await ctx.db.delete(args.promotionId);
    return null;
  },
});
