import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { AR_OFFSET_MS, dateFromTimestamp, hourFromTimestamp } from "./lib/timezone";

type StatusField =
  | "createdCount"
  | "paidCount"
  | "inPreparationCount"
  | "readyCount"
  | "pickedUpCount"
  | "cancelledCount";

const STATUS_TO_FIELD: Record<string, StatusField> = {
  created: "createdCount",
  paid: "paidCount",
  in_preparation: "inPreparationCount",
  ready: "readyCount",
  picked_up: "pickedUpCount",
  cancelled: "cancelledCount",
};

const DEFAULTS = {
  totalOrders: 0,
  createdCount: 0,
  paidCount: 0,
  inPreparationCount: 0,
  readyCount: 0,
  pickedUpCount: 0,
  cancelledCount: 0,
  totalRevenue: 0,
  topProducts: [] as Array<{
    productId: Id<"products">;
    productName: string;
    quantity: number;
    revenue: number;
  }>,
  prepTimeTotalMs: 0,
  prepTimeCount: 0,
  hourlyCounts: new Array(24).fill(0) as number[],
};

/**
 * Find or create a dailyStats row for a vendor+branch+date combination.
 * Returns the row (existing or newly created) and a boolean indicating
 * whether it was newly created.
 */
async function ensureDailyStatsRow(
  ctx: any,
  vendorId: Id<"vendors">,
  branchId: Id<"branches"> | undefined,
  date: string,
): Promise<{ row: any; created: boolean }> {
  const existing =
    branchId !== undefined
      ? await ctx.db
          .query("dailyStats")
          .withIndex("byBranchAndDate", (q: any) =>
            q.eq("branchId", branchId).eq("date", date),
          )
          .first()
      : await ctx.db
          .query("dailyStats")
          .withIndex("byVendorAndDate", (q: any) =>
            q.eq("vendorId", vendorId).eq("date", date),
          )
          .first();

  if (existing) {
    return { row: existing, created: false };
  }

  const id = await ctx.db.insert("dailyStats", {
    vendorId,
    branchId,
    date,
    ...DEFAULTS,
  });
  const row = await ctx.db.get(id);
  return { row: row!, created: true };
}

/**
 * Merge product counts into the existing topProducts array.
 * Keeps top 10 by quantity, descending.
 */
function mergeTopProducts(
  existing: Array<{
    productId: Id<"products">;
    productName: string;
    quantity: number;
    revenue: number;
  }>,
  incoming: Array<{
    productId: Id<"products">;
    productName: string;
    quantity: number;
    revenue: number;
  }>,
): Array<{
  productId: Id<"products">;
  productName: string;
  quantity: number;
  revenue: number;
}> {
  const map = new Map<string, { productId: Id<"products">; productName: string; quantity: number; revenue: number }>();
  for (const p of existing) {
    map.set(p.productId, { ...p });
  }
  for (const p of incoming) {
    const existing = map.get(p.productId);
    if (existing) {
      existing.quantity += p.quantity;
      existing.revenue += p.revenue;
    } else {
      map.set(p.productId, { ...p });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 10);
}

/**
 * Shadow-write: update dailyStats when an order status changes.
 *
 * Snapshot semantics:
 * - Decrements previous status counter on the order's CREATION date.
 * - Increments new status counter on TODAY's date.
 * - When the same date, both decrement and increment happen on the same row.
 * - On "picked_up": also records revenue, prep time, top products,
 *   and hourly counts on the creation date.
 *
 * Called via ctx.runMutation from order status mutations.
 */
export const upsertDailyStats = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    orderCreationTime: v.number(),
    prevStatus: v.optional(
      v.union(
        v.literal("created"),
        v.literal("paid"),
        v.literal("in_preparation"),
        v.literal("ready"),
        v.literal("picked_up"),
        v.literal("cancelled"),
      ),
    ),
    newStatus: v.union(
      v.literal("paid"),
      v.literal("in_preparation"),
      v.literal("ready"),
      v.literal("picked_up"),
      v.literal("cancelled"),
    ),
    totalAmount: v.optional(v.number()),
    prepTimeMs: v.optional(v.number()),
    items: v.optional(
      v.array(
        v.object({
          productId: v.id("products"),
          productName: v.string(),
          quantity: v.number(),
          subtotal: v.number(),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const creationDate = dateFromTimestamp(args.orderCreationTime);
    const todayDate = dateFromTimestamp(Date.now());
    const creationHour = hourFromTimestamp(args.orderCreationTime);

    // 1. Decrement previous status on creation date (if prevStatus provided)
    if (args.prevStatus) {
      const prevField = STATUS_TO_FIELD[args.prevStatus];
      if (prevField) {
        const { row: creationRow } = await ensureDailyStatsRow(
          ctx,
          args.vendorId,
          args.branchId,
          creationDate,
        );
        await ctx.db.patch(creationRow._id, {
          [prevField]: Math.max(0, (creationRow[prevField] as number) - 1),
          totalOrders: Math.max(0, (creationRow.totalOrders as number) - 1),
        });
      }
    }

    // 2. Increment new status on today's date
    const newField = STATUS_TO_FIELD[args.newStatus];
    const { row: todayRow, created: todayCreated } = await ensureDailyStatsRow(
      ctx,
      args.vendorId,
      args.branchId,
      todayDate,
    );

    const patchFields: Record<string, any> = {
      [newField]: (todayRow[newField] as number) + 1,
      totalOrders: todayCreated
        ? 1
        : (todayRow.totalOrders as number) + 1,
    };

    // 3. On picked_up: record revenue, prep time, top products, hourly counts
    if (args.newStatus === "picked_up") {
      if (args.totalAmount !== undefined) {
        patchFields.totalRevenue =
          (todayRow.totalRevenue as number) + args.totalAmount;
      }
      if (args.prepTimeMs !== undefined) {
        patchFields.prepTimeTotalMs =
          (todayRow.prepTimeTotalMs as number) + args.prepTimeMs;
        patchFields.prepTimeCount =
          (todayRow.prepTimeCount as number) + 1;
      }
      if (args.items !== undefined && args.items.length > 0) {
        patchFields.topProducts = mergeTopProducts(
          todayRow.topProducts as any[],
          args.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            revenue: item.subtotal,
          })),
        );
      }
      // Hourly count on creation date
      const hourly = [...(todayRow.hourlyCounts as number[])];
      if (creationHour >= 0 && creationHour < 24) {
        hourly[creationHour] += 1;
      }
      patchFields.hourlyCounts = hourly;
    }

    await ctx.db.patch(todayRow._id, patchFields);
  },
});

/**
 * Reconciliation mutation: rebuild a single day's dailyStats from raw orders.
 * Used for drift correction and manual audit.
 *
 * Deletes existing dailyStats for the given vendor+date and rebuilds it
 * by scanning all orders created on that date via the time-indexed scan.
 */
export const rebuildDay = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    date: v.string(), // "YYYY-MM-DD"
  },
  handler: async (ctx, args) => {
    // Scan AR-local day boundaries (UTC-3), matching dateFromTimestamp() semantics
    const startOfDay = new Date(args.date + "T00:00:00").getTime() + AR_OFFSET_MS;
    const endOfDay = new Date(args.date + "T23:59:59.999").getTime() + AR_OFFSET_MS;

    // Delete existing dailyStats row for this vendor/date
    const existing =
      args.branchId !== undefined
        ? await ctx.db
            .query("dailyStats")
            .withIndex("byBranchAndDate", (q) =>
              q.eq("branchId", args.branchId).eq("date", args.date),
            )
            .first()
        : await ctx.db
            .query("dailyStats")
            .withIndex("byVendorAndDate", (q) =>
              q.eq("vendorId", args.vendorId).eq("date", args.date),
            )
            .first();

    if (existing) {
      await ctx.db.delete(existing._id);
    }

    // Scan orders created on this date
    const orders =
      args.branchId !== undefined
        ? await ctx.db
            .query("orders")
            .withIndex("byBranchAndTime", (q: any) =>
              q.eq("branchId", args.branchId).gte("_creationTime", startOfDay).lte("_creationTime", endOfDay),
            )
            .collect()
        : await ctx.db
            .query("orders")
            .withIndex("byVendorAndTime", (q: any) =>
              q.eq("vendorId", args.vendorId).gte("_creationTime", startOfDay).lte("_creationTime", endOfDay),
            )
            .collect();

    if (orders.length === 0) {
      return { rebuilt: false, totalOrders: 0 };
    }

    // Compute aggregates
    let createdCount = 0;
    let paidCount = 0;
    let inPreparationCount = 0;
    let readyCount = 0;
    let pickedUpCount = 0;
    let cancelledCount = 0;
    let totalRevenue = 0;
    let prepTimeTotalMs = 0;
    let prepTimeCount = 0;
    const hourlyCounts = new Array(24).fill(0);
    const productMap = new Map<
      string,
      { productId: Id<"products">; productName: string; quantity: number; revenue: number }
    >();

    for (const order of orders) {
      switch (order.status) {
        case "created":
          createdCount++;
          break;
        case "paid":
          paidCount++;
          break;
        case "in_preparation":
          inPreparationCount++;
          break;
        case "ready":
          readyCount++;
          break;
        case "picked_up":
          pickedUpCount++;
          totalRevenue += order.totalAmount;
          if (order.prepTimeMs !== undefined) {
            prepTimeTotalMs += order.prepTimeMs;
            prepTimeCount++;
          }
          for (const item of order.items) {
            const existing = productMap.get(item.productId);
            if (existing) {
              existing.quantity += item.quantity;
              existing.revenue += item.subtotal;
            } else {
              productMap.set(item.productId, {
                productId: item.productId,
                productName: item.productName,
                quantity: item.quantity,
                revenue: item.subtotal,
              });
            }
          }
          break;
        case "cancelled":
          cancelledCount++;
          break;
      }

      const hour = hourFromTimestamp(order._creationTime);
      if (hour >= 0 && hour < 24 && order.status === "picked_up") {
        hourlyCounts[hour] += 1;
      }
    }

    const totalOrders = orders.length;
    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10);

    await ctx.db.insert("dailyStats", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      date: args.date,
      totalOrders,
      createdCount,
      paidCount,
      inPreparationCount,
      readyCount,
      pickedUpCount,
      cancelledCount,
      totalRevenue,
      topProducts,
      prepTimeTotalMs,
      prepTimeCount,
      hourlyCounts,
    });

    return {
      rebuilt: true,
      totalOrders,
      pickedUpCount,
      cancelledCount,
      totalRevenue,
    };
  },
});

/**
 * Track a new order creation in dailyStats.
 * Increments createdCount and totalOrders on the order's creation date.
 *
 * ONLY updates an existing dailyStats row. If no row exists for the date,
 * does nothing — creating a sparsely-populated row here would poison
 * sessionReport's dual-path reads by making it skip the time-indexed fallback.
 *
 * Called via ctx.runMutation from order creation mutations.
 */
export const incrementCreation = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    orderCreationTime: v.number(),
  },
  handler: async (ctx, args) => {
    const date = dateFromTimestamp(args.orderCreationTime);

    // Only update existing rows — never create.
    // Creating a row with only createdCount + totalOrders would cause
    // sessionReport to use the partial dailyStats instead of the full
    // time-indexed fallback, producing incorrect zeroed-out aggregates.
    const existing =
      args.branchId !== undefined
        ? await ctx.db
            .query("dailyStats")
            .withIndex("byBranchAndDate", (q: any) =>
              q.eq("branchId", args.branchId).eq("date", date),
            )
            .first()
        : await ctx.db
            .query("dailyStats")
            .withIndex("byVendorAndDate", (q: any) =>
              q.eq("vendorId", args.vendorId).eq("date", date),
            )
            .first();

    if (!existing) {
      return;
    }

    await ctx.db.patch(existing._id, {
      createdCount: (existing.createdCount as number) + 1,
      totalOrders: (existing.totalOrders as number) + 1,
    });
  },
});
