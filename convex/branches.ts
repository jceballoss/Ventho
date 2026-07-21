import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import {
  getAuthUser,
  getAccessibleBranches,
  requirePermission,
  requireBranchAccess,
} from "./authHelpers";

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

const configValidator = v.object({
  autoAcceptOrders: v.boolean(),
  preparationTimeDefault: v.number(),
  paymentMethods: v.array(v.string()),
  whatsappNotifications: v.boolean(),
  paymentMode: v.optional(v.union(v.literal("pay_first"), v.literal("pay_after"))),
  mercadoPago: v.optional(v.object({
    connected: v.boolean(),
    publicKey: v.optional(v.string()),
    mpUserId: v.optional(v.number()),
    connectedAt: v.optional(v.number()),
    refreshStatus: v.optional(v.union(v.literal("healthy"), v.literal("failed"))),
  })),
});

/**
 * List branches the current user can access for a vendor.
 */
export const listForVendor = query({
  args: {
    vendorId: v.id("vendors"),
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return [];

    // Must be staff (or platform admin) of the vendor to list branches.
    if (!auth.user.isPlatformAdmin) {
      const staff = await ctx.db
        .query("staff")
        .withIndex("byUserAndVendor", (q) =>
          q.eq("userId", auth.user._id).eq("vendorId", args.vendorId),
        )
        .unique();
      if (staff === null) return [];
    }

    return await getAccessibleBranches(ctx, args.vendorId, {
      includeInactive: args.includeInactive,
    });
  },
});

/**
 * Get a single branch if the user has access.
 */
export const getById = query({
  args: { branchId: v.id("branches") },
  handler: async (ctx, args) => {
    const branch = await ctx.db.get(args.branchId);
    if (branch === null) return null;

    const accessible = await getAccessibleBranches(ctx, branch.vendorId, {
      includeInactive: true,
    });
    return accessible.find((b) => b._id === args.branchId) ?? null;
  },
});

/**
 * Resolve vendor + branch by public slugs (customer menu).
 */
export const getBySlugs = query({
  args: {
    vendorSlug: v.string(),
    branchSlug: v.string(),
  },
  handler: async (ctx, args) => {
    const vendor = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", args.vendorSlug))
      .unique();
    if (vendor === null || !vendor.active) return null;

    const branch = await ctx.db
      .query("branches")
      .withIndex("byVendorAndSlug", (q) =>
        q.eq("vendorId", vendor._id).eq("slug", args.branchSlug),
      )
      .unique();
    if (branch === null || !branch.active) return null;

    return { vendor, branch };
  },
});

/**
 * Create a branch. Requires branches.manage.
 */
export const create = mutation({
  args: {
    vendorId: v.id("vendors"),
    name: v.string(),
    address: v.string(),
    slug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { vendor } = await requirePermission(
      ctx,
      args.vendorId,
      "branches.manage",
    );

    if (vendor.vendorType === "productora") {
      throw new Error("Las productoras no tienen sucursales");
    }

    const name = args.name.trim();
    if (name.length === 0) throw new Error("El nombre es obligatorio");

    const slug = slugify(args.slug?.trim() || name) || "sucursal";

    const conflict = await ctx.db
      .query("branches")
      .withIndex("byVendorAndSlug", (q) =>
        q.eq("vendorId", args.vendorId).eq("slug", slug),
      )
      .unique();
    if (conflict !== null) {
      throw new Error("Ya existe una sucursal con ese slug");
    }

    return await ctx.db.insert("branches", {
      vendorId: args.vendorId,
      name,
      address: args.address.trim(),
      slug,
      active: true,
      createdAt: Date.now(),
      config: { ...vendor.config },
      lastOrderNumber: 0,
    });
  },
});

/**
 * Update branch name, address, slug, or config.
 */
export const update = mutation({
  args: {
    branchId: v.id("branches"),
    name: v.optional(v.string()),
    address: v.optional(v.string()),
    slug: v.optional(v.string()),
    config: v.optional(configValidator),
    logoStorageId: v.optional(v.id("_storage")),
    coverStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    await requireBranchAccess(ctx, args.branchId, "branches.manage");

    const branch = await ctx.db.get(args.branchId);
    if (branch === null) throw new Error("Branch not found");

    const patch: {
      name?: string;
      address?: string;
      slug?: string;
      config?: typeof branch.config;
      logoStorageId?: typeof args.logoStorageId;
      coverStorageId?: typeof args.coverStorageId;
    } = {};

    if (args.name !== undefined) {
      const name = args.name.trim();
      if (name.length === 0) throw new Error("El nombre es obligatorio");
      patch.name = name;
    }
    if (args.address !== undefined) {
      patch.address = args.address.trim();
    }
    if (args.slug !== undefined) {
      const slug = slugify(args.slug);
      if (slug.length === 0) throw new Error("Slug inválido");
      const conflict = await ctx.db
        .query("branches")
        .withIndex("byVendorAndSlug", (q) =>
          q.eq("vendorId", branch.vendorId).eq("slug", slug),
        )
        .unique();
      if (conflict !== null && conflict._id !== args.branchId) {
        throw new Error("Ya existe una sucursal con ese slug");
      }
      patch.slug = slug;
    }
    if (args.config !== undefined) {
      patch.config = args.config;
    }
    if (args.logoStorageId !== undefined) {
      patch.logoStorageId = args.logoStorageId;
    }
    if (args.coverStorageId !== undefined) {
      patch.coverStorageId = args.coverStorageId;
    }

    await ctx.db.patch(args.branchId, patch);
    return args.branchId;
  },
});

/**
 * Soft-deactivate a branch. Cannot deactivate the last active branch.
 */
export const deactivate = mutation({
  args: { branchId: v.id("branches") },
  handler: async (ctx, args) => {
    const { branch } = await requireBranchAccess(
      ctx,
      args.branchId,
      "branches.manage",
    );

    const siblings = await ctx.db
      .query("branches")
      .withIndex("byVendor", (q) => q.eq("vendorId", branch.vendorId))
      .collect();
    const activeCount = siblings.filter((b) => b.active).length;
    if (branch.active && activeCount <= 1) {
      throw new Error("No puedes desactivar la única sucursal activa");
    }

    await ctx.db.patch(args.branchId, { active: false });
    return args.branchId;
  },
});

/**
 * Re-activate a previously deactivated branch.
 */
export const activate = mutation({
  args: { branchId: v.id("branches") },
  handler: async (ctx, args) => {
    await requireBranchAccess(ctx, args.branchId, "branches.manage");
    await ctx.db.patch(args.branchId, { active: true });
    return args.branchId;
  },
});

/**
 * Assign a staff member to a branch.
 */
export const assignStaff = mutation({
  args: {
    branchId: v.id("branches"),
    staffId: v.id("staff"),
  },
  handler: async (ctx, args) => {
    const { user, branch } = await requireBranchAccess(
      ctx,
      args.branchId,
      "staff.manage",
    );

    const staff = await ctx.db.get(args.staffId);
    if (staff === null || staff.vendorId !== branch.vendorId) {
      throw new Error("Staff member not found for this vendor");
    }

    // Owners have implicit access — no need to assign.
    if (staff.role === "owner") {
      return null;
    }

    const existing = await ctx.db
      .query("branchStaff")
      .withIndex("byStaffAndBranch", (q) =>
        q.eq("staffId", args.staffId).eq("branchId", args.branchId),
      )
      .unique();
    if (existing !== null) return existing._id;

    return await ctx.db.insert("branchStaff", {
      staffId: args.staffId,
      branchId: args.branchId,
      assignedBy: user._id,
      assignedAt: Date.now(),
    });
  },
});

/**
 * Remove a staff member's assignment from a branch.
 */
export const unassignStaff = mutation({
  args: {
    branchId: v.id("branches"),
    staffId: v.id("staff"),
  },
  handler: async (ctx, args) => {
    await requireBranchAccess(ctx, args.branchId, "staff.manage");

    const existing = await ctx.db
      .query("branchStaff")
      .withIndex("byStaffAndBranch", (q) =>
        q.eq("staffId", args.staffId).eq("branchId", args.branchId),
      )
      .unique();
    if (existing === null) return null;

    await ctx.db.delete(existing._id);
    return existing._id;
  },
});

/**
 * Set the full list of branch assignments for a staff member (replaces).
 */
export const setStaffBranches = mutation({
  args: {
    staffId: v.id("staff"),
    branchIds: v.array(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const staff = await ctx.db.get(args.staffId);
    if (staff === null) throw new Error("Staff member not found");

    const { user } = await requirePermission(
      ctx,
      staff.vendorId,
      "staff.manage",
    );

    if (staff.role === "owner") {
      throw new Error("Los owners tienen acceso a todas las sucursales");
    }

    // Validate all branches belong to the vendor.
    for (const branchId of args.branchIds) {
      const branch = await ctx.db.get(branchId);
      if (branch === null || branch.vendorId !== staff.vendorId) {
        throw new Error("Sucursal inválida");
      }
    }

    const current = await ctx.db
      .query("branchStaff")
      .withIndex("byStaff", (q) => q.eq("staffId", args.staffId))
      .collect();

    const desired = new Set(args.branchIds);
    const currentIds = new Set(current.map((c) => c.branchId));

    for (const row of current) {
      if (!desired.has(row.branchId)) {
        await ctx.db.delete(row._id);
      }
    }

    for (const branchId of args.branchIds) {
      if (!currentIds.has(branchId)) {
        await ctx.db.insert("branchStaff", {
          staffId: args.staffId,
          branchId,
          assignedBy: user._id,
          assignedAt: Date.now(),
        });
      }
    }

    return args.branchIds;
  },
});

/**
 * List staff assigned to a branch (plus owners who have implicit access).
 */
export const getStaffForBranch = query({
  args: { branchId: v.id("branches") },
  handler: async (ctx, args) => {
    const branch = await ctx.db.get(args.branchId);
    if (branch === null) return [];

    await requirePermission(ctx, branch.vendorId, "staff.manage");

    const assignments = await ctx.db
      .query("branchStaff")
      .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
      .collect();

    return await Promise.all(
      assignments.map(async (a) => {
        const staff = await ctx.db.get(a.staffId);
        const user = staff ? await ctx.db.get(staff.userId) : null;
        return {
          assignmentId: a._id,
          staffId: a.staffId,
          userId: staff?.userId,
          name: user?.name ?? "Sin nombre",
          email: user?.email ?? "",
          role: staff?.role ?? "",
          assignedAt: a.assignedAt,
        };
      }),
    );
  },
});

/**
 * List branch IDs assigned to a staff member.
 */
export const getBranchesForStaff = query({
  args: { staffId: v.id("staff") },
  handler: async (ctx, args) => {
    const staff = await ctx.db.get(args.staffId);
    if (staff === null) return [];

    await requirePermission(ctx, staff.vendorId, "staff.manage");

    if (staff.role === "owner") {
      const all = await ctx.db
        .query("branches")
        .withIndex("byVendor", (q) => q.eq("vendorId", staff.vendorId))
        .collect();
      return all.map((b) => b._id);
    }

    const assignments = await ctx.db
      .query("branchStaff")
      .withIndex("byStaff", (q) => q.eq("staffId", args.staffId))
      .collect();
    return assignments.map((a) => a.branchId);
  },
});
