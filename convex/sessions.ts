import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUser, requirePermission, requireBranchAccess } from "./authHelpers";

export const getActive = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    if (args.branchId !== undefined) {
      return await ctx.db
        .query("vendorSessions")
        .withIndex("byBranchAndStatus", (q) =>
          q.eq("branchId", args.branchId).eq("status", "active"),
        )
        .first();
    }
    return await ctx.db
      .query("vendorSessions")
      .withIndex("byVendorAndStatus", (q) =>
        q.eq("vendorId", args.vendorId).eq("status", "active"),
      )
      .first();
  },
});

export const start = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "sessions.manage");
      effectiveVendorId = branch.vendorId;
    } else {
      await requirePermission(ctx, args.vendorId, "sessions.manage");
    }

    // Ensure no active session already exists for this branch/vendor
    const existing =
      args.branchId !== undefined
        ? await ctx.db
            .query("vendorSessions")
            .withIndex("byBranchAndStatus", (q) =>
              q.eq("branchId", args.branchId).eq("status", "active"),
            )
            .first()
        : await ctx.db
            .query("vendorSessions")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", effectiveVendorId).eq("status", "active"),
            )
            .first();

    if (existing !== null) {
      throw new Error("An active session already exists for this vendor");
    }

    const sessionId = await ctx.db.insert("vendorSessions", {
      vendorId: effectiveVendorId,
      branchId: args.branchId,
      status: "active",
      startedAt: Date.now(),
    });

    return sessionId;
  },
});

export const end = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "sessions.manage");
      effectiveVendorId = branch.vendorId;
    } else {
      await requirePermission(ctx, args.vendorId, "sessions.manage");
    }

    // Find active session
    const activeSession =
      args.branchId !== undefined
        ? await ctx.db
            .query("vendorSessions")
            .withIndex("byBranchAndStatus", (q) =>
              q.eq("branchId", args.branchId).eq("status", "active"),
            )
            .first()
        : await ctx.db
            .query("vendorSessions")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", effectiveVendorId).eq("status", "active"),
            )
            .first();

    if (activeSession === null) {
      throw new Error("No active session to end");
    }

    await ctx.db.patch(activeSession._id, {
      status: "inactive",
      endedAt: Date.now(),
    });
  },
});

export const toggle = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "sessions.manage");
      effectiveVendorId = branch.vendorId;
    } else {
      await requirePermission(ctx, args.vendorId, "sessions.manage");
    }

    // Check if active session exists
    const activeSession =
      args.branchId !== undefined
        ? await ctx.db
            .query("vendorSessions")
            .withIndex("byBranchAndStatus", (q) =>
              q.eq("branchId", args.branchId).eq("status", "active"),
            )
            .first()
        : await ctx.db
            .query("vendorSessions")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", effectiveVendorId).eq("status", "active"),
            )
            .first();

    if (activeSession !== null) {
      // End the active session
      await ctx.db.patch(activeSession._id, {
        status: "inactive",
        endedAt: Date.now(),
      });
      return { action: "ended" as const, sessionId: activeSession._id };
    }

    // Start a new session
    const sessionId = await ctx.db.insert("vendorSessions", {
      vendorId: effectiveVendorId,
      branchId: args.branchId,
      status: "active",
      startedAt: Date.now(),
    });

    return { action: "started" as const, sessionId };
  },
});

export const listForVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const sessions =
      args.branchId !== undefined
        ? await ctx.db
            .query("vendorSessions")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
            .collect()
        : await ctx.db
            .query("vendorSessions")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .collect();

    return sessions
      .map((s) => ({
        _id: s._id,
        status: s.status,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
      }))
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 30);
  },
});

export const getActiveForCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return null;

    // Try staff-based lookup first
    const staffMembership = await ctx.db
      .query("staff")
      .withIndex("byUser", (q) => q.eq("userId", auth.user._id))
      .first();

    let vendorId;
    if (staffMembership !== null) {
      vendorId = staffMembership.vendorId;
    } else {
      // Fallback: ownerId legacy lookup (pre-migration)
      const vendor = await ctx.db
        .query("vendors")
        .withIndex("byOwner", (q) => q.eq("ownerId", auth.user._id))
        .first();
      if (vendor === null) return null;
      vendorId = vendor._id;
    }

    // Find active session for this vendor
    const activeSession = await ctx.db
      .query("vendorSessions")
      .withIndex("byVendorAndStatus", (q) =>
        q.eq("vendorId", vendorId).eq("status", "active"),
      )
      .first();

    return activeSession;
  },
});
