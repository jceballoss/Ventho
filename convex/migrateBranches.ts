import { internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

/**
 * One-shot migration: creates a default "Sucursal principal" for every
 * gastronomic vendor and backfills branchId on operational documents.
 *
 * Run manually via Convex dashboard or:
 *   npx convex run migrateBranches:run '{}'
 *
 * Idempotent — safe to run multiple times.
 */

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const vendors = await ctx.db.query("vendors").collect();
    let branchesCreated = 0;
    let docsPatched = 0;

    for (const vendor of vendors) {
      if (vendor.vendorType === "productora") continue;

      const existingBranches = await ctx.db
        .query("branches")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();

      let branchId: Id<"branches">;

      if (existingBranches.length === 0) {
        branchId = await ctx.db.insert("branches", {
          vendorId: vendor._id,
          name: "Sucursal principal",
          address: "",
          slug: "principal",
          active: true,
          createdAt: Date.now(),
          config: { ...vendor.config },
          lastOrderNumber: vendor.lastOrderNumber ?? 0,
          logoStorageId: vendor.logoStorageId,
          coverStorageId: vendor.coverStorageId,
        });
        branchesCreated++;
      } else {
        const principal =
          existingBranches.find((b) => b.slug === "principal") ??
          existingBranches[0];
        branchId = principal._id;
      }

      // Backfill each operational table that has byVendor + optional branchId.
      const categories = await ctx.db
        .query("categories")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of categories) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      const products = await ctx.db
        .query("products")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of products) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      const optionGroups = await ctx.db
        .query("optionGroups")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of optionGroups) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      for (const product of products) {
        const productOptions = await ctx.db
          .query("options")
          .withIndex("byProduct", (q) => q.eq("productId", product._id))
          .collect();
        for (const doc of productOptions) {
          if (doc.branchId === undefined) {
            await ctx.db.patch(doc._id, { branchId });
            docsPatched++;
          }
        }
      }

      const promotions = await ctx.db
        .query("promotions")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of promotions) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      const promotionTargets = await ctx.db
        .query("promotionTargets")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of promotionTargets) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      // Orders: use byVendorAndStatus for each status, or collect via filter.
      // There is no byVendor-only index; scan byVendorAndStatus statuses.
      const orderStatuses = [
        "created",
        "paid",
        "in_preparation",
        "ready",
        "picked_up",
        "cancelled",
      ] as const;
      for (const status of orderStatuses) {
        const orders = await ctx.db
          .query("orders")
          .withIndex("byVendorAndStatus", (q) =>
            q.eq("vendorId", vendor._id).eq("status", status),
          )
          .collect();
        for (const doc of orders) {
          if (doc.branchId === undefined) {
            await ctx.db.patch(doc._id, { branchId });
            docsPatched++;
          }
        }
      }

      const sessions = await ctx.db
        .query("vendorSessions")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of sessions) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      const tables = await ctx.db
        .query("tables")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of tables) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      const tableSessions = await ctx.db
        .query("tableSessions")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of tableSessions) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }

      const reservations = await ctx.db
        .query("reservations")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .collect();
      for (const doc of reservations) {
        if (doc.branchId === undefined) {
          await ctx.db.patch(doc._id, { branchId });
          docsPatched++;
        }
      }
    }

    return { branchesCreated, docsPatched };
  },
});
