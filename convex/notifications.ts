import { query, mutation, internalMutation, internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUser } from "./authHelpers";

// Enqueue a notification — called from order/licitacion lifecycle mutations
export const enqueue = internalMutation({
  args: {
    userId: v.id("users"),
    orderId: v.optional(v.id("orders")),
    licitacionId: v.optional(v.id("licitaciones")),
    type: v.union(v.literal("browser"), v.literal("in_app")),
    title: v.string(),
    body: v.string(),
    metadata: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("notifications", {
      userId: args.userId,
      orderId: args.orderId,
      licitacionId: args.licitacionId,
      type: args.type,
      title: args.title,
      body: args.body,
      status: "pending",
      retryCount: 0,
      metadata: args.metadata,
    });
  },
});

// Dispatch pending notifications — runs on cron every 30s
export const dispatch = internalAction({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.runQuery(
      internal.notifications.listPending,
      {},
    );

    for (const notification of pending) {
      try {
        // In MVP, Convex reactive queries ARE the notification mechanism.
        // Browser push with service workers is Phase 2.
        // Mark as sent so the client knows it was processed.
        await ctx.runMutation(internal.notifications.markSent, {
          notificationId: notification._id,
        });
      } catch (error) {
        console.error(`Failed to dispatch notification ${notification._id}:`, error);
        const newRetryCount = notification.retryCount + 1;
        if (newRetryCount >= 3) {
          await ctx.runMutation(internal.notifications.markFailed, {
            notificationId: notification._id,
          });
        } else {
          await ctx.runMutation(internal.notifications.incrementRetry, {
            notificationId: notification._id,
          });
        }
      }
    }
  },
});

// Internal query: list pending notifications for dispatch (oldest first, max 50)
export const listPending = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("notifications")
      .withIndex("byStatus", (q) => q.eq("status", "pending"))
      .order("asc")
      .take(50);
  },
});

// Public query: list notifications for the current user
export const listByUser = query({
  args: {
    status: v.optional(v.union(v.literal("pending"), v.literal("sent"), v.literal("failed"))),
  },
  handler: async (ctx, args) => {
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

    if (args.status) {
      return await ctx.db
        .query("notifications")
        .withIndex("byUserAndStatus", (q) =>
          q.eq("userId", user._id).eq("status", args.status!),
        )
        .order("desc")
        .take(50);
    }

    return await ctx.db
      .query("notifications")
      .withIndex("byUserAndStatus", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(50);
  },
});

// Mark a single notification as read (must belong to the current user)
export const markRead = mutation({
  args: { notificationId: v.id("notifications") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return null;

    const notification = await ctx.db.get(args.notificationId);
    if (notification === null || notification.userId !== auth.user._id) {
      return null;
    }
    if (notification.readAt == null) {
      await ctx.db.patch(args.notificationId, { readAt: Date.now() });
    }
    return null;
  },
});

// Mark all of the current user's unread notifications as read
export const markAllRead = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return null;

    const recent = await ctx.db
      .query("notifications")
      .withIndex("byUserAndStatus", (q) => q.eq("userId", auth.user._id))
      .order("desc")
      .take(100);

    const now = Date.now();
    for (const notification of recent) {
      if (notification.readAt == null) {
        await ctx.db.patch(notification._id, { readAt: now });
      }
    }
    return null;
  },
});

// Internal helper mutations for dispatch
export const markSent = internalMutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.notificationId, { status: "sent" });
  },
});

export const markFailed = internalMutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.notificationId, { status: "failed" });
  },
});

export const incrementRetry = internalMutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const notification = await ctx.db.get(args.notificationId);
    if (notification !== null) {
      await ctx.db.patch(args.notificationId, {
        retryCount: notification.retryCount + 1,
      });
    }
  },
});