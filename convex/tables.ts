import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requirePermission, requireBranchAccess } from "./authHelpers";

export const listByVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    if (args.branchId !== undefined) {
      return await ctx.db
        .query("tables")
        .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
        .order("asc")
        .collect();
    }
    return await ctx.db
      .query("tables")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .order("asc")
      .collect();
  },
});

export const get = query({
  args: { tableId: v.id("tables") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.tableId);
  },
});

export const create = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    number: v.number(),
    shape: v.union(v.literal("round"), v.literal("square"), v.literal("rectangle")),
    seats: v.number(),
    x: v.number(),
    y: v.number(),
    width: v.number(),
    height: v.number(),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "tables.manage");
      effectiveVendorId = branch.vendorId;
    } else {
      await requirePermission(ctx, args.vendorId, "tables.manage");
    }

    return await ctx.db.insert("tables", {
      vendorId: effectiveVendorId,
      branchId: args.branchId,
      name: args.name,
      number: args.number,
      shape: args.shape,
      seats: args.seats,
      status: "available",
      x: args.x,
      y: args.y,
      width: args.width,
      height: args.height,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("tables"),
    name: v.optional(v.string()),
    number: v.optional(v.number()),
    shape: v.optional(v.union(v.literal("round"), v.literal("square"), v.literal("rectangle"))),
    seats: v.optional(v.number()),
    status: v.optional(
      v.union(v.literal("available"), v.literal("occupied"), v.literal("reserved"), v.literal("blocked")),
    ),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const table = await ctx.db.get(args.id);
    if (table === null) {
      throw new Error("Table not found");
    }

    if (table.branchId !== undefined) {
      await requireBranchAccess(ctx, table.branchId, "tables.manage");
    } else {
      await requirePermission(ctx, table.vendorId, "tables.manage");
    }

    const { id, ...updates } = args;
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value;
      }
    }
    await ctx.db.patch(id, patch);
  },
});

export const updatePosition = mutation({
  args: {
    id: v.id("tables"),
    x: v.number(),
    y: v.number(),
  },
  handler: async (ctx, args) => {
    const table = await ctx.db.get(args.id);
    if (table === null) {
      throw new Error("Table not found");
    }

    if (table.branchId !== undefined) {
      await requireBranchAccess(ctx, table.branchId, "tables.manage");
    } else {
      await requirePermission(ctx, table.vendorId, "tables.manage");
    }

    await ctx.db.patch(args.id, { x: args.x, y: args.y });
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("tables"),
    status: v.union(
      v.literal("available"),
      v.literal("occupied"),
      v.literal("reserved"),
      v.literal("blocked"),
    ),
  },
  handler: async (ctx, args) => {
    const table = await ctx.db.get(args.id);
    if (table === null) {
      throw new Error("Table not found");
    }

    if (table.branchId !== undefined) {
      await requireBranchAccess(ctx, table.branchId, "tables.manage");
    } else {
      await requirePermission(ctx, table.vendorId, "tables.manage");
    }

    // If setting to "available", check no active sessions remain
    if (args.status === "available") {
      const activeSession = await ctx.db
        .query("tableSessions")
        .withIndex("byTableAndStatus", (q) =>
          q.eq("tableId", args.id).eq("status", "active"),
        )
        .first();

      if (activeSession !== null) {
        throw new Error("No se puede liberar la mesa: hay una sesión activa");
      }
    }

    await ctx.db.patch(args.id, { status: args.status });
  },
});

/** Asigna (o quita) el garzón responsable de una mesa. */
export const assignStaff = mutation({
  args: {
    id: v.id("tables"),
    staffId: v.optional(v.id("staff")),
  },
  handler: async (ctx, args) => {
    const table = await ctx.db.get(args.id);
    if (table === null) {
      throw new Error("Table not found");
    }
    if (table.branchId !== undefined) {
      await requireBranchAccess(ctx, table.branchId, "tables.manage");
    } else {
      await requirePermission(ctx, table.vendorId, "tables.manage");
    }
    if (args.staffId !== undefined) {
      const staff = await ctx.db.get(args.staffId);
      if (staff === null || staff.vendorId !== table.vendorId) {
        throw new Error("Miembro del staff no válido");
      }
    }
    await ctx.db.patch(args.id, { assignedStaffId: args.staffId });
  },
});

export const remove = mutation({
  args: { id: v.id("tables") },
  handler: async (ctx, args) => {
    const table = await ctx.db.get(args.id);
    if (table === null) {
      throw new Error("Table not found");
    }

    if (table.branchId !== undefined) {
      await requireBranchAccess(ctx, table.branchId, "tables.manage");
    } else {
      await requirePermission(ctx, table.vendorId, "tables.manage");
    }

    // Check that no active tableSession exists for this table
    const activeSession = await ctx.db
      .query("tableSessions")
      .withIndex("byTableAndStatus", (q) =>
        q.eq("tableId", args.id).eq("status", "active"),
      )
      .first();

    if (activeSession !== null) {
      throw new Error("Cierra la sesión activa primero");
    }

    await ctx.db.delete(args.id);
  },
});
