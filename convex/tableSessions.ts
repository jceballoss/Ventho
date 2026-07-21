import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requirePermission, requireBranchAccess } from "./authHelpers";

export const listActiveByVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const sessions =
      args.branchId !== undefined
        ? await ctx.db
            .query("tableSessions")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
            .filter((q) => q.eq(q.field("status"), "active"))
            .collect()
        : await ctx.db
            .query("tableSessions")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .filter((q) => q.eq(q.field("status"), "active"))
            .collect();

    // Enrich with table info
    return await Promise.all(
      sessions.map(async (session) => {
        const table = await ctx.db.get(session.tableId);
        return { ...session, table };
      }),
    );
  },
});

export const getActiveForTable = query({
  args: { tableId: v.id("tables") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("tableSessions")
      .withIndex("byTableAndStatus", (q) =>
        q.eq("tableId", args.tableId).eq("status", "active"),
      )
      .first();
  },
});

export const openOrCreate = mutation({
  args: {
    tableId: v.id("tables"),
  },
  handler: async (ctx, args) => {
    // No auth required — guest scanning QR code
    // The table ID itself serves as the access key

    const table = await ctx.db.get(args.tableId);
    if (table === null) {
      throw new Error("Table not found");
    }

    // Only allow opening sessions on available or already-occupied tables
    if (table.status !== "available" && table.status !== "occupied") {
      throw new Error("Esta mesa no está disponible");
    }

    // Check if an active session already exists for this table
    const existingSession = await ctx.db
      .query("tableSessions")
      .withIndex("byTableAndStatus", (q) =>
        q.eq("tableId", args.tableId).eq("status", "active"),
      )
      .first();

    if (existingSession !== null) {
      // Return existing session — join it
      return existingSession._id;
    }

    // Create new session, propagating branchId from table
    const sessionId = await ctx.db.insert("tableSessions", {
      tableId: args.tableId,
      vendorId: table.vendorId,
      branchId: table.branchId,
      status: "active",
      startedAt: Date.now(),
    });

    // Set table status to occupied
    await ctx.db.patch(args.tableId, { status: "occupied" });

    return sessionId;
  },
});

export const close = mutation({
  args: {
    sessionId: v.id("tableSessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (session === null) {
      throw new Error("Session not found");
    }

    let user;
    if (session.branchId !== undefined) {
      const result = await requireBranchAccess(ctx, session.branchId, "sessions.manage");
      user = result.user;
    } else {
      const result = await requirePermission(ctx, session.vendorId, "sessions.manage");
      user = result.user;
    }

    // Close the session
    await ctx.db.patch(args.sessionId, {
      status: "completed",
      closedAt: Date.now(),
      closedBy: user._id,
    });

    // Check if all sessions for this table are now closed
    const remainingActive = await ctx.db
      .query("tableSessions")
      .withIndex("byTableAndStatus", (q) =>
        q.eq("tableId", session.tableId).eq("status", "active"),
      )
      .first();

    if (remainingActive === null) {
      // No more active sessions — free the table
      const table = await ctx.db.get(session.tableId);
      // Only set to available if currently occupied (don't override reserved/blocked)
      if (table !== null && table.status === "occupied") {
        await ctx.db.patch(session.tableId, { status: "available" });
      }
    }
  },
});
