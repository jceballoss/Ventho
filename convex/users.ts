import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const getCurrentUser = query({
    args: {},
    handler: async (ctx) => {
        const identity = await ctx.auth.getUserIdentity();

        if (identity === null) {
            return null;
        }
        return await ctx.db
            .query("users")
            .withIndex("byExternalId", (q) => q.eq("externalId", identity.tokenIdentifier))
            .unique();
    },
});

/**
 * Called by the Clerk webhook (server-to-server) to upsert users.
 * Idempotent: if the user already exists, updates name/email/image/isPlatformAdmin.
 * Clerk is the source of truth for isPlatformAdmin — always sync on update.
 */
export const upsertFromClerk = internalMutation({
    args: {
        tokenIdentifier: v.string(),
        email: v.string(),
        name: v.string(),
        imageUrl: v.optional(v.string()),
        isPlatformAdmin: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const existingUser = await ctx.db
            .query("users")
            .withIndex("byExternalId", (q) => q.eq("externalId", args.tokenIdentifier))
            .unique();

        if (existingUser !== null) {
            // Update existing user info from Clerk — always sync isPlatformAdmin
            await ctx.db.patch(existingUser._id, {
                name: args.name,
                email: args.email,
                imageUrl: args.imageUrl,
                isPlatformAdmin: args.isPlatformAdmin ?? false,
            });
            return existingUser._id;
        }

        // Create new user.
        const userId = await ctx.db.insert("users", {
            name: args.name,
            email: args.email,
            externalId: args.tokenIdentifier,
            imageUrl: args.imageUrl,
            isPlatformAdmin: args.isPlatformAdmin ?? false,
        });

        return userId;
    },
});

/**
 * Called by the Clerk webhook (server-to-server) when a user is deleted in Clerk.
 * Idempotent: if the user no longer exists, it's a no-op.
 * Also cleans up the user's staff memberships to avoid dangling references.
 */
export const deleteFromClerk = internalMutation({
    args: {
        tokenIdentifier: v.string(),
    },
    handler: async (ctx, args) => {
        const user = await ctx.db
            .query("users")
            .withIndex("byExternalId", (q) => q.eq("externalId", args.tokenIdentifier))
            .unique();

        if (user === null) {
            return;
        }

        // Remove staff memberships tied to this user.
        const memberships = await ctx.db
            .query("staff")
            .withIndex("byUser", (q) => q.eq("userId", user._id))
            .collect();
        for (const membership of memberships) {
            await ctx.db.delete(membership._id);
        }

        await ctx.db.delete(user._id);
    },
});

/**
 * Fallback: called from the frontend if Clerk webhook hasn't fired yet
 * or during development before webhooks are configured.
 * Idempotent — if user exists, it's a no-op.
 */
export const store = mutation({
    args: {
        isPlatformAdmin: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const identity = await ctx.auth.getUserIdentity();
        if (identity === null) {
            throw new Error("Not authenticated");
        }

        const existingUser = await ctx.db
            .query("users")
            .withIndex("byExternalId", (q) => q.eq("externalId", identity.tokenIdentifier))
            .unique();

        if (existingUser !== null) {
            // If isPlatformAdmin was explicitly provided and user doesn't have it yet, update
            if (args.isPlatformAdmin !== undefined && existingUser.isPlatformAdmin === undefined) {
                await ctx.db.patch(existingUser._id, { isPlatformAdmin: args.isPlatformAdmin });
            }
            return existingUser._id;
        }

        const userId = await ctx.db.insert("users", {
            name: identity.name ?? "Unknown",
            email: identity.email ?? "",
            externalId: identity.tokenIdentifier,
            imageUrl: identity.pictureUrl,
            isPlatformAdmin: args.isPlatformAdmin ?? false,
        });

        return userId;
    },
});