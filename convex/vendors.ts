import { query, mutation, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUser, requirePermission } from "./authHelpers";

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const getLogoUrl = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor?.logoStorageId) return null;
    return await ctx.storage.getUrl(vendor.logoStorageId);
  },
});

export const getCoverUrl = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor?.coverStorageId) return null;
    return await ctx.storage.getUrl(vendor.coverStorageId);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    vendorType: v.union(
      v.literal("productora"),
      v.literal("local"),
      v.literal("restaurante"),
    ),
    parentVendorId: v.optional(v.id("vendors")),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      throw new Error("Not authenticated");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("byExternalId", (q) => q.eq("externalId", identity.tokenIdentifier))
      .unique();

    if (user === null) {
      throw new Error("User not found");
    }

    // Check slug uniqueness
    const existing = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", args.slug))
      .unique();

    if (existing !== null) {
      throw new Error("Slug already taken");
    }

    const defaultConfig = {
      autoAcceptOrders: false,
      preparationTimeDefault: 15,
      paymentMethods: ["cash"],
      whatsappNotifications: false,
    };

    const vendorId = await ctx.db.insert("vendors", {
      name: args.name,
      slug: args.slug,
      ownerId: user._id,
      vendorType: args.vendorType,
      parentVendorId: args.parentVendorId,
      description: args.description,
      active: true,
      config: defaultConfig,
      lastOrderNumber: 0,
    });

    // The creator becomes the owner (staff is the source of truth for access).
    await ctx.db.insert("staff", {
      userId: user._id,
      vendorId,
      role: "owner",
      acceptedAt: Date.now(),
    });

    // Gastronomic vendors get a default principal branch for operations.
    if (args.vendorType === "local" || args.vendorType === "restaurante") {
      await ctx.db.insert("branches", {
        vendorId,
        name: "Sucursal principal",
        address: "",
        slug: "principal",
        active: true,
        createdAt: Date.now(),
        config: defaultConfig,
        lastOrderNumber: 0,
      });
    }

    return vendorId;
  },
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", args.slug))
      .unique();
  },
});

export const getById = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.vendorId);
  },
});

/**
 * Legacy: list vendors by ownerId. Kept for backward compat during migration.
 */
export const listByOwner = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      return [];
    }

    const user = await ctx.db
      .query("users")
      .withIndex("byExternalId", (q) => q.eq("externalId", identity.tokenIdentifier))
      .unique();

    if (user === null) {
      return [];
    }

    return await ctx.db
      .query("vendors")
      .withIndex("byOwner", (q) => q.eq("ownerId", user._id))
      .collect();
  },
});

/**
 * Staff-based vendor listing for the current user.
 * Returns all vendors where the user has a staff membership.
 */
export const getMyVendors = query({
  args: {},
  handler: async (ctx) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return [];

    // Get all staff memberships for this user
    const memberships = await ctx.db
      .query("staff")
      .withIndex("byUser", (q) => q.eq("userId", auth.user._id))
      .collect();

    if (memberships.length === 0) {
      // Fallback: legacy ownerId lookup
      return await ctx.db
        .query("vendors")
        .withIndex("byOwner", (q) => q.eq("ownerId", auth.user._id))
        .collect();
    }

    // Fetch all vendors for which the user has staff membership
    const vendorIds = memberships.map((m) => m.vendorId);
    const vendors = await Promise.all(
      vendorIds.map((vid) => ctx.db.get(vid)),
    );
    return vendors.filter((v): v is NonNullable<typeof v> => v !== null);
  },
});

export const update = mutation({
  args: {
    vendorId: v.id("vendors"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    active: v.optional(v.boolean()),
    logoStorageId: v.optional(v.id("_storage")),
    coverStorageId: v.optional(v.id("_storage")),
    // Clears the cover image (patching a field to undefined deletes it).
    removeCover: v.optional(v.boolean()),
    rubroId: v.optional(v.id("cuisineCategories")),
    // Clears the rubro (patching a field to undefined deletes it).
    removeRubro: v.optional(v.boolean()),
    config: v.optional(
      v.object({
        autoAcceptOrders: v.boolean(),
        preparationTimeDefault: v.number(),
        paymentMethods: v.array(v.string()),
        whatsappNotifications: v.boolean(),
        paymentMode: v.optional(v.union(v.literal("pay_first"), v.literal("pay_after"))),
        mercadoPago: v.optional(
          v.object({
            connected: v.boolean(),
            publicKey: v.optional(v.string()),
            mpUserId: v.optional(v.number()),
            connectedAt: v.optional(v.number()),
            refreshStatus: v.optional(v.union(v.literal("healthy"), v.literal("failed"))),
          }),
        ),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "vendor.update");

    const { vendorId, removeCover, removeRubro, ...updates } = args;
    // Remove undefined values to avoid patching with undefined
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value;
      }
    }
    // Explicit removal: patching a field to undefined deletes it in Convex.
    if (removeCover) {
      patch.coverStorageId = undefined;
    }
    if (removeRubro) {
      patch.rubroId = undefined;
    }
    await ctx.db.patch(vendorId, patch);
  },
});

/**
 * Marks the vendor's guided onboarding tour as finished (completed or skipped).
 * Idempotent: once set, subsequent calls keep the original timestamp.
 */
export const completeOnboarding = mutation({
  args: {
    vendorId: v.id("vendors"),
  },
  handler: async (ctx, args) => {
    const { vendor } = await requirePermission(ctx, args.vendorId, "vendor.update");
    if (vendor.onboardingCompletedAt !== undefined) return;
    await ctx.db.patch(args.vendorId, { onboardingCompletedAt: Date.now() });
  },
});

export const updateSlug = mutation({
  args: {
    vendorId: v.id("vendors"),
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "vendor.update");

    // Check slug uniqueness
    const existing = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", args.slug))
      .unique();

    if (existing !== null && existing._id !== args.vendorId) {
      throw new Error("Slug already taken");
    }

    await ctx.db.patch(args.vendorId, { slug: args.slug });
  },
});

export const disconnectMercadoPago = mutation({
  args: {
    vendorId: v.id("vendors"),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "settings.manage");

    await ctx.runMutation(internal.mercadopago.disconnectMercadoPago, {
      vendorId: args.vendorId,
    });
  },
});

export const getMercadoPagoStatus = query({
  args: {
    vendorId: v.id("vendors"),
  },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor) throw new Error("Vendor not found");

    return vendor.config.mercadoPago ?? {
      connected: false,
    };
  },
});

export const incrementOrderNumber = internalMutation({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (vendor === null) {
      throw new Error("Vendor not found");
    }
    const nextNumber = (vendor.lastOrderNumber ?? 0) + 1;
    await ctx.db.patch(args.vendorId, { lastOrderNumber: nextNumber });
    return nextNumber;
  },
});
