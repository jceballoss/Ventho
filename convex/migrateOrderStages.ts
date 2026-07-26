import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { seedDefaultStages, loadStages } from "./orderStages";
import type { SystemBucket } from "./orderStages";

/**
 * Migración one-shot: para comercios gastronómicos existentes crea la plantilla
 * por defecto de etapas (si no la tienen) y mapea cada orden + evento al
 * `stageId` correspondiente según su `status` (systemBucket).
 *
 * Ejecutar con:  npx convex run migrateOrderStages:run
 * Preview:       npx convex run migrateOrderStages:run '{"dryRun": true}'
 */
export const run = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? false;
    const vendors = await ctx.db.query("vendors").collect();

    let vendorsSeeded = 0;
    let ordersUpdated = 0;
    let eventsUpdated = 0;

    for (const vendor of vendors) {
      if (vendor.vendorType !== "local" && vendor.vendorType !== "restaurante") {
        continue;
      }

      // 1. Sembrar etapas por defecto si no existen (a nivel vendor).
      if (!dryRun) {
        await seedDefaultStages(ctx, vendor._id, undefined);
      }
      vendorsSeeded++;

      const stages = await loadStages(ctx, vendor._id, undefined);
      // Mapa bucket -> etapa preferida (obligatoria de menor orden).
      const stageByBucket = new Map<SystemBucket, Doc<"orderStages">>();
      for (const stage of stages.filter((s) => s.active)) {
        const existing = stageByBucket.get(stage.systemBucket);
        if (
          existing === undefined ||
          (stage.isRequired && !existing.isRequired) ||
          (stage.isRequired === existing.isRequired &&
            stage.sortOrder < existing.sortOrder)
        ) {
          stageByBucket.set(stage.systemBucket, stage);
        }
      }

      // 2. Mapear órdenes del vendor a stageId según su status.
      const buckets: SystemBucket[] = [
        "created",
        "paid",
        "in_preparation",
        "ready",
        "picked_up",
        "cancelled",
      ];
      for (const bucket of buckets) {
        const orders = await ctx.db
          .query("orders")
          .withIndex("byVendorAndStatus", (q) =>
            q.eq("vendorId", vendor._id).eq("status", bucket),
          )
          .collect();
        const stage = stageByBucket.get(bucket);
        if (stage === undefined) continue;
        for (const order of orders) {
          if (order.stageId !== undefined) continue; // ya migrada
          if (!dryRun) {
            await ctx.db.patch(order._id, { stageId: stage._id });
          }
          ordersUpdated++;

          // 3. Mapear los eventos de la orden a la etapa por su toStatus.
          const events = await ctx.db
            .query("orderEvents")
            .withIndex("byOrder", (q) => q.eq("orderId", order._id))
            .collect();
          for (const ev of events) {
            if (ev.stageId !== undefined) continue;
            const evStage = stageByBucket.get(ev.toStatus as SystemBucket);
            if (evStage === undefined) continue;
            if (!dryRun) {
              await ctx.db.patch(ev._id, {
                stageId: evStage._id,
                stageName: evStage.name,
              });
            }
            eventsUpdated++;
          }
        }
      }
    }

    return { dryRun, vendorsSeeded, ordersUpdated, eventsUpdated };
  },
});
