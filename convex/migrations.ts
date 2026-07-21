import { Migrations } from "@convex-dev/migrations";
import { components } from "./_generated/api.js";
import type { DataModel } from "./_generated/dataModel.js";
import { internalMutation } from "./_generated/server";
import { dateFromTimestamp, hourFromTimestamp } from "./lib/timezone";

const STATUS_TO_FIELD: Record<string, string> = {
  created: "createdCount",
  paid: "paidCount",
  in_preparation: "inPreparationCount",
  ready: "readyCount",
  picked_up: "pickedUpCount",
  cancelled: "cancelledCount",
};

export const migrations = new Migrations<DataModel>(components.migrations);

/**
 * Backfill dailyStats from existing orders.
 *
 * Iterates every order document and incrementally builds dailyStats rows
 * grouped by vendor + date. Processes serially per batch to avoid OCC
 * conflicts on the same dailyStats row.
 *
 * Usage:
 *   # Dry run (one batch, rolled back)
 *   npx convex run migrations:backfillDailyStats '{"dryRun": true}'
 *
 *   # Run backfill
 *   npx convex run migrations:backfillDailyStats
 *
 *   # In production
 *   npx convex run migrations:backfillDailyStats --prod
 *
 * Idempotency: if the migration is restarted, orders that were already
 * counted in a previous run will be double-counted into dailyStats rows.
 * To start fresh, delete all dailyStats rows first:
 *   npx convex run migrations:clearDailyStats --prod
 *   npx convex run migrations:backfillDailyStats --prod
 */
export const backfillDailyStats = migrations.define({
  table: "orders",
  batchSize: 100,
  migrateOne: async (ctx, order) => {
    const date = dateFromTimestamp(order._creationTime);
    const statusField = STATUS_TO_FIELD[order.status];
    if (!statusField) return; // unknown status, skip

    // Find existing dailyStats row for vendor+date
    const existing = await ctx.db
      .query("dailyStats")
      .withIndex("byVendorAndDate", (q) =>
        q.eq("vendorId", order.vendorId).eq("date", date),
      )
      .first();

    if (existing) {
      const patchFields: Record<string, any> = {
        totalOrders: existing.totalOrders + 1,
        [statusField]: (existing as any)[statusField] + 1,
      };

      if (order.status === "picked_up") {
        patchFields.totalRevenue = existing.totalRevenue + order.totalAmount;
        if (order.prepTimeMs !== undefined) {
          patchFields.prepTimeTotalMs =
            existing.prepTimeTotalMs + order.prepTimeMs;
          patchFields.prepTimeCount = existing.prepTimeCount + 1;
        }

        // Merge top products
        const productMap = new Map<
          string,
          { productId: string; productName: string; quantity: number; revenue: number }
        >();
        for (const p of existing.topProducts) {
          productMap.set(p.productId, { ...p });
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
        patchFields.topProducts = Array.from(productMap.values())
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 10);

        // Hourly counts
        const hourly = [...existing.hourlyCounts];
        const hour = hourFromTimestamp(order._creationTime);
        if (hour >= 0 && hour < 24) {
          hourly[hour] += 1;
        }
        patchFields.hourlyCounts = hourly;
      }

      await ctx.db.patch(existing._id, patchFields);
    } else {
      // Create new dailyStats row
      const hourlyCounts = new Array(24).fill(0);
      const hour = hourFromTimestamp(order._creationTime);
      if (hour >= 0 && hour < 24 && order.status === "picked_up") {
        hourlyCounts[hour] = 1;
      }

      await ctx.db.insert("dailyStats", {
        vendorId: order.vendorId,
        branchId: order.branchId,
        date,
        totalOrders: 1,
        createdCount: order.status === "created" ? 1 : 0,
        paidCount: order.status === "paid" ? 1 : 0,
        inPreparationCount: order.status === "in_preparation" ? 1 : 0,
        readyCount: order.status === "ready" ? 1 : 0,
        pickedUpCount: order.status === "picked_up" ? 1 : 0,
        cancelledCount: order.status === "cancelled" ? 1 : 0,
        totalRevenue: order.status === "picked_up" ? order.totalAmount : 0,
        topProducts:
          order.status === "picked_up"
            ? order.items.map((item) => ({
                productId: item.productId,
                productName: item.productName,
                quantity: item.quantity,
                revenue: item.subtotal,
              })).sort((a, b) => b.quantity - a.quantity).slice(0, 10)
            : [],
        prepTimeTotalMs:
          order.status === "picked_up" && order.prepTimeMs !== undefined
            ? order.prepTimeMs
            : 0,
        prepTimeCount:
          order.status === "picked_up" && order.prepTimeMs !== undefined
            ? 1
            : 0,
        hourlyCounts,
      });
    }
  },
});

/**
 * Clear all dailyStats rows. Run before restarting the backfill migration
 * to avoid double-counting.
 */
export const clearDailyStats = internalMutation({
  args: {},
  handler: async (ctx) => {
    const allRows = await ctx.db.query("dailyStats").collect();
    for (const row of allRows) {
      await ctx.db.delete(row._id);
    }
    return { deleted: allRows.length };
  },
});
