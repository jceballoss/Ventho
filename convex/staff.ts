import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUser, requirePermission } from "./authHelpers";

/**
 * List all staff memberships for the current user.
 * Used by the frontend to determine which vendors the user can access.
 */
export const getMyMemberships = query({
  args: {},
  handler: async (ctx) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return [];
    return await ctx.db
      .query("staff")
      .withIndex("byUser", (q) => q.eq("userId", auth.user._id))
      .collect();
  },
});

/**
 * Get the current user's staff membership for a specific vendor.
 * Returns null if the user is not a staff member of this vendor.
 */
export const getMyMembership = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return null;
    return await ctx.db
      .query("staff")
      .withIndex("byUserAndVendor", (q) =>
        q.eq("userId", auth.user._id).eq("vendorId", args.vendorId),
      )
      .unique();
  },
});

/**
 * List all staff members for a vendor.
 * Requires "staff.manage" permission (or platform admin).
 */
export const getStaffForVendor = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "staff.manage");
    return await ctx.db
      .query("staff")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
  },
});

/**
 * Add a user as a staff member of a vendor.
 * Requires "staff.manage" permission.
 * Dedup: throws if the user is already a staff member.
 */
export const addStaffMember = mutation({
  args: {
    vendorId: v.id("vendors"),
    userId: v.id("users"),
    role: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.vendorId, "staff.manage");

    // Dedup: check if already a member
    const existing = await ctx.db
      .query("staff")
      .withIndex("byUserAndVendor", (q) =>
        q.eq("userId", args.userId).eq("vendorId", args.vendorId),
      )
      .unique();

    if (existing !== null) {
      throw new Error("User is already a staff member of this vendor");
    }

    return await ctx.db.insert("staff", {
      userId: args.userId,
      vendorId: args.vendorId,
      role: args.role,
      invitedBy: user._id,
      acceptedAt: Date.now(),
    });
  },
});

/**
 * Remove a staff member from a vendor.
 * Requires "staff.manage" permission.
 * Guards against removing the last owner.
 */
export const removeStaffMember = mutation({
  args: { staffId: v.id("staff") },
  handler: async (ctx, args) => {
    const staff = await ctx.db.get(args.staffId);
    if (staff === null) throw new Error("Staff member not found");

    await requirePermission(ctx, staff.vendorId, "staff.manage");

    // Guard: cannot remove the last owner
    if (staff.role === "owner") {
      const owners = await ctx.db
        .query("staff")
        .withIndex("byVendor", (q) => q.eq("vendorId", staff.vendorId))
        .filter((q) => q.eq(q.field("role"), "owner"))
        .collect();

      if (owners.length <= 1) {
        throw new Error("Cannot remove the last owner of a vendor");
      }
    }

    await ctx.db.delete(args.staffId);
  },
});
