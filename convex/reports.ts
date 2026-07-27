import { query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { dateFromTimestamp, hourFromTimestamp } from "./lib/timezone";

type DailyStatsDoc = Doc<"dailyStats">;
type OrderDoc = Doc<"orders">;

/**
 * Main session report query.
 *
 * Dual-path reads (Phase B3):
 * - Aggregations prefer dailyStats (pre-computed per-vendor/date rows).
 * - For dates where dailyStats is missing (not yet backfilled), falls back
 *   to a time-indexed scan of orders.
 * - recentSales always uses a time-indexed scan (last 8 delivered).
 *
 * Contract: ReportsPage.tsx calls api.reports.sessionReport({ vendorId, branchId?, from?, to? }).
 * Return shape unchanged: { from, to, statusCounts, totalOrders, activeOrders, deliveredOrders,
 *   cancelledOrders, revenue, deliveryRate, avgTicket, topProducts, recentSales, salesByHour, avgPrepMs }
 */
export const sessionReport = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const from = args.from ?? 0;
    const to = args.to ?? Date.now();

    // ── Try dailyStats path first (Phase B3) ──────────────────────────
    const fromDate = dateFromTimestamp(from);
    const toDate = dateFromTimestamp(to);

    const dailyStatsRows: DailyStatsDoc[] =
      args.branchId !== undefined
        ? await ctx.db
            .query("dailyStats")
            .withIndex("byBranchAndDate", (q) =>
              q.eq("branchId", args.branchId!).gte("date", fromDate).lte("date", toDate),
            )
            .collect()
        : await ctx.db
            .query("dailyStats")
            .withIndex("byVendorAndDate", (q) =>
              q.eq("vendorId", args.vendorId).gte("date", fromDate).lte("date", toDate),
            )
            .collect();

    const dailyStatsByDate = new Map<string, DailyStatsDoc>(
      dailyStatsRows.map((r: DailyStatsDoc) => [r.date, r]),
    );

    // ── Time-indexed scan for dates missing dailyStats + recentSales ───
    const orders: OrderDoc[] =
      args.branchId !== undefined
        ? await ctx.db
            .query("orders")
            .withIndex("byBranchAndTime", (q: any) =>
              q.eq("branchId", args.branchId!).gte("_creationTime", from).lte("_creationTime", to),
            )
            .collect()
        : await ctx.db
            .query("orders")
            .withIndex("byVendorAndTime", (q: any) =>
              q.eq("vendorId", args.vendorId).gte("_creationTime", from).lte("_creationTime", to),
            )
            .collect();

    // Group orders by date for fallback aggregation
    const ordersByDate = new Map<string, OrderDoc[]>();
    for (const o of orders) {
      const d = dateFromTimestamp(o._creationTime);
      if (!ordersByDate.has(d)) ordersByDate.set(d, []);
      ordersByDate.get(d)!.push(o);
    }

    // ── Merge: dailyStats where available, time-indexed fallback otherwise ──
    let totalRevenue = 0;
    let pickedUpCount = 0;
    let cancelledCount = 0;
    let createdCount = 0;
    let paidCount = 0;
    let inPreparationCount = 0;
    let readyCount = 0;
    let prepTimeTotalMs = 0;
    let prepTimeCount = 0;
    const salesByHour = new Array(24).fill(0) as number[];
    const deliveredOrders: OrderDoc[] = [];
    const productMap = new Map<
      string,
      { name: string; quantity: number; revenue: number }
    >();

    // Process each date in the window
    const allDates = new Set<string>();
    for (const d of dailyStatsByDate.keys()) allDates.add(d);
    for (const d of ordersByDate.keys()) allDates.add(d);

    for (const date of allDates) {
      const statsRow = dailyStatsByDate.get(date);
      const fallbackOrders = ordersByDate.get(date);

      if (statsRow) {
        // dailyStats path: read pre-aggregated metrics
        totalRevenue += statsRow.totalRevenue;
        pickedUpCount += statsRow.pickedUpCount;
        cancelledCount += statsRow.cancelledCount;
        createdCount += statsRow.createdCount;
        paidCount += statsRow.paidCount;
        inPreparationCount += statsRow.inPreparationCount;
        readyCount += statsRow.readyCount;
        prepTimeTotalMs += statsRow.prepTimeTotalMs;
        prepTimeCount += statsRow.prepTimeCount;

        for (let h = 0; h < 24; h++) {
          salesByHour[h] += statsRow.hourlyCounts[h];
        }

        // Merge top products
        for (const p of statsRow.topProducts) {
          const existing = productMap.get(p.productId);
          if (existing) {
            existing.quantity += p.quantity;
            existing.revenue += p.revenue;
          } else {
            productMap.set(p.productId, {
              name: p.productName,
              quantity: p.quantity,
              revenue: p.revenue,
            });
          }
        }
      } else if (fallbackOrders) {
        // Fallback: compute from raw orders for this date
        for (const o of fallbackOrders) {
          switch (o.status) {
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
              totalRevenue += o.totalAmount;
              deliveredOrders.push(o);
              if (o.prepTimeMs !== undefined) {
                prepTimeTotalMs += o.prepTimeMs;
                prepTimeCount++;
              }
              for (const item of o.items) {
                const existing = productMap.get(item.productId);
                if (existing) {
                  existing.quantity += item.quantity;
                  existing.revenue += item.subtotal;
                } else {
                  productMap.set(item.productId, {
                    name: item.productName,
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
          const h = hourFromTimestamp(o._creationTime);
          if (h >= 0 && h < 24 && o.status === "picked_up") {
            salesByHour[h] += 1;
          }
        }
      }
    }

    // ── Compute derived metrics ───────────────────────────────────────
    const totalOrders =
      createdCount + paidCount + inPreparationCount + readyCount + pickedUpCount + cancelledCount;
    const activeOrders = createdCount + paidCount + inPreparationCount + readyCount;
    const revenue = totalRevenue;
    const deliveryRate = totalOrders > 0 ? pickedUpCount / totalOrders : 0;
    const avgTicket = pickedUpCount > 0 ? revenue / pickedUpCount : 0;
    const avgPrepMs =
      prepTimeCount > 0 ? Math.round(prepTimeTotalMs / prepTimeCount) : null;

    const statusCounts = {
      created: createdCount,
      paid: paidCount,
      in_preparation: inPreparationCount,
      ready: readyCount,
      picked_up: pickedUpCount,
      cancelled: cancelledCount,
    };

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    // ── Recent sales (time-indexed scan, last 8 delivered) ────────────
    const allOrders: OrderDoc[] =
      args.branchId !== undefined
        ? await ctx.db
            .query("orders")
            .withIndex("byBranchAndTime", (q: any) =>
              q.eq("branchId", args.branchId!).gte("_creationTime", from).lte("_creationTime", to),
            )
            .order("desc")
            .collect()
        : await ctx.db
            .query("orders")
            .withIndex("byVendorAndTime", (q: any) =>
              q.eq("vendorId", args.vendorId).gte("_creationTime", from).lte("_creationTime", to),
            )
            .order("desc")
            .collect();

    const recentSales = allOrders
      .filter((o: OrderDoc) => o.status === "picked_up")
      .slice(0, 8)
      .map((o: OrderDoc) => ({
        orderNumber: o.orderNumber,
        name: o.pickupName,
        totalAmount: o.totalAmount,
        at: o._creationTime,
      }));

    return {
      from,
      to,
      statusCounts,
      totalOrders,
      activeOrders,
      deliveredOrders: pickedUpCount,
      cancelledOrders: cancelledCount,
      revenue,
      deliveryRate,
      avgTicket,
      topProducts,
      recentSales,
      salesByHour,
      avgPrepMs,
    };
  },
});

const TERMINAL_BUCKETS = new Set(["picked_up", "cancelled"]);

/**
 * KPIs agnósticos a la etapa: tiempo promedio por etapa, cuello de botella,
 * incumplimiento de umbrales (targetMinutes) y métricas de mesas (rotación,
 * duración media de sesión y ticket por mesa). Reconstruye la línea de tiempo
 * de cada pedido desde orderEvents, por lo que funciona con cualquier ciclo
 * de vida configurado.
 */
export const stageKpis = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const from = args.from ?? 0;
    const to = args.to ?? Date.now();

    // Etapas configuradas (activas) → nombres + umbrales.
    const stages: Doc<"orderStages">[] =
      args.branchId !== undefined
        ? await ctx.db
            .query("orderStages")
            .withIndex("byBranchAndActive", (q) =>
              q.eq("branchId", args.branchId!).eq("active", true),
            )
            .collect()
        : await ctx.db
            .query("orderStages")
            .withIndex("byVendorAndActive", (q) =>
              q.eq("vendorId", args.vendorId).eq("active", true),
            )
            .collect();

    const stageMeta = new Map<
      string,
      { name: string; targetMinutes?: number; sortOrder: number }
    >();
    for (const s of stages) {
      stageMeta.set(s._id, {
        name: s.name,
        targetMinutes: s.targetMinutes,
        sortOrder: s.sortOrder,
      });
    }

    // Pedidos en la ventana.
    const orders: OrderDoc[] =
      args.branchId !== undefined
        ? await ctx.db
            .query("orders")
            .withIndex("byBranchAndTime", (q: any) =>
              q.eq("branchId", args.branchId!).gte("_creationTime", from).lte("_creationTime", to),
            )
            .collect()
        : await ctx.db
            .query("orders")
            .withIndex("byVendorAndTime", (q: any) =>
              q.eq("vendorId", args.vendorId).gte("_creationTime", from).lte("_creationTime", to),
            )
            .collect();

    type StageAgg = { totalMs: number; count: number; breaches: number };
    const agg = new Map<string, StageAgg>();
    const now = Date.now();

    for (const order of orders) {
      const events = await ctx.db
        .query("orderEvents")
        .withIndex("byOrder", (q) => q.eq("orderId", order._id))
        .collect();
      events.sort((a, b) => a.timestamp - b.timestamp);
      if (events.length === 0) continue;

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.stageId === undefined) continue;
        // Fin del tramo: siguiente evento, o "ahora" si el pedido sigue en
        // esta etapa y no es terminal.
        const isTerminal = TERMINAL_BUCKETS.has(ev.toStatus);
        const end =
          i + 1 < events.length
            ? events[i + 1].timestamp
            : isTerminal
              ? ev.timestamp
              : now;
        const durationMs = Math.max(0, end - ev.timestamp);

        const key = ev.stageId;
        const cur = agg.get(key) ?? { totalMs: 0, count: 0, breaches: 0 };
        cur.totalMs += durationMs;
        cur.count += 1;
        const meta = stageMeta.get(key);
        if (
          meta?.targetMinutes !== undefined &&
          durationMs > meta.targetMinutes * 60000
        ) {
          cur.breaches += 1;
        }
        agg.set(key, cur);
      }
    }

    const stageRows = Array.from(agg.entries())
      .map(([stageId, a]) => {
        const meta = stageMeta.get(stageId);
        return {
          stageId: stageId as Id<"orderStages">,
          name: meta?.name ?? "Etapa",
          sortOrder: meta?.sortOrder ?? 999,
          avgMs: a.count > 0 ? Math.round(a.totalMs / a.count) : 0,
          count: a.count,
          targetMinutes: meta?.targetMinutes,
          breaches: a.breaches,
          breachRate: a.count > 0 ? a.breaches / a.count : 0,
        };
      })
      .sort((x, y) => x.sortOrder - y.sortOrder);

    // Cuello de botella: etapa con mayor tiempo promedio.
    let bottleneck: (typeof stageRows)[number] | null = null;
    for (const row of stageRows) {
      if (bottleneck === null || row.avgMs > bottleneck.avgMs) {
        bottleneck = row;
      }
    }

    // ── Métricas de mesas ──────────────────────────────────────
    const sessions: Doc<"tableSessions">[] =
      args.branchId !== undefined
        ? await ctx.db
            .query("tableSessions")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId!))
            .collect()
        : await ctx.db
            .query("tableSessions")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .collect();

    const windowSessions = sessions.filter(
      (s) => s.startedAt >= from && s.startedAt <= to,
    );

    // Ticket por sesión de mesa (suma de pedidos entregados de la sesión).
    const ticketBySession = new Map<string, number>();
    for (const o of orders) {
      if (o.tableSessionId && o.status === "picked_up") {
        ticketBySession.set(
          o.tableSessionId,
          (ticketBySession.get(o.tableSessionId) ?? 0) + o.totalAmount,
        );
      }
    }

    const completed = windowSessions.filter((s) => s.closedAt !== undefined);
    const totalDurationMs = completed.reduce(
      (sum, s) => sum + ((s.closedAt ?? s.startedAt) - s.startedAt),
      0,
    );
    const distinctTables = new Set(windowSessions.map((s) => s.tableId)).size;
    const ticketValues = Array.from(ticketBySession.values());
    const avgTableTicket =
      ticketValues.length > 0
        ? Math.round(
            ticketValues.reduce((s, v) => s + v, 0) / ticketValues.length,
          )
        : 0;

    const tableMetrics = {
      sessions: windowSessions.length,
      completedSessions: completed.length,
      avgSessionMin:
        completed.length > 0
          ? Math.round(totalDurationMs / completed.length / 60000)
          : 0,
      turnsPerTable:
        distinctTables > 0
          ? Math.round((windowSessions.length / distinctTables) * 10) / 10
          : 0,
      avgTableTicket,
    };

    return {
      from,
      to,
      stages: stageRows,
      bottleneck,
      ordersAnalyzed: orders.length,
      tableMetrics,
    };
  },
});
