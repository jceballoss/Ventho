/**
 * One-time seed + verify script for smoke-testing the Reports screen.
 *
 * Usage:
 *   npx convex run seedReports:seed
 *   npx convex run seedReports:verify
 *
 * The seed inserts orders directly (internalMutation) so it runs without
 * Clerk authentication. It finds the vendor "ochomil", its principal branch,
 * and the latest vendor session (or creates a closed one). Then it creates
 * 18 orders with varied statuses across the session time window.
 *
 * The verify function calls `api.reports.sessionReport` and returns the full
 * report object so you can inspect every section by hand.
 */
import { internalMutation, internalQuery } from "./_generated/server";
import { api } from "./_generated/api";
import { v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

// ── Types ──────────────────────────────────────────────────────────────

type OrderItem = {
  productId: Id<"products">;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

/** Build an order item payload in one line. */
function mkItem(
  productId: Id<"products">,
  productName: string,
  qty: number,
  unitPrice: number,
): OrderItem {
  return { productId, productName, quantity: qty, unitPrice, subtotal: unitPrice * qty };
}

interface OrderSpec {
  status: Doc<"orders">["status"];
  items: OrderItem[];
  prepTimeMs?: number;
  paymentMethod?: string;
}

// ── Seed ───────────────────────────────────────────────────────────────

export const seed = internalMutation({
  args: {
    vendorSlug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const slug = args.vendorSlug ?? "ochomil";

    // 1. Find vendor ────────────────────────────────────────────────
    const vendor = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", slug))
      .first();
    if (vendor === null) {
      throw new Error(`Vendor with slug "${slug}" not found. Create one first.`);
    }

    // 2. Find branch ─────────────────────────────────────────────────
    const principalBranch = await ctx.db
      .query("branches")
      .withIndex("byVendorAndSlug", (q) =>
        q.eq("vendorId", vendor._id).eq("slug", "principal"),
      )
      .first();

    let branch: Doc<"branches"> | null = principalBranch;
    if (branch === null) {
      branch = await ctx.db
        .query("branches")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .first();
      if (branch === null) {
        throw new Error(
          `No branch found for vendor "${slug}". Create a branch first.`,
        );
      }
    }

    const branchId: Id<"branches"> = branch._id;

    // 3. Find or create latest session ───────────────────────────────
    const sessions = await ctx.db
      .query("vendorSessions")
      .withIndex("byBranch", (q) => q.eq("branchId", branchId))
      .order("desc")
      .collect();

    const latestSession = sessions.length > 0 ? sessions[0] : null;

    const now = Date.now();
    const EIGHT_HOURS = 8 * 60 * 60 * 1000;
    const ONE_HOUR = 1 * 60 * 60 * 1000;

    let sessionId: Id<"vendorSessions">;
    let sessionFrom: number;
    let sessionTo: number;

    if (latestSession !== null) {
      sessionId = latestSession._id;
      sessionFrom = latestSession.startedAt;
      sessionTo = latestSession.endedAt ?? now;
    } else {
      // Create a closed session spanning 8h ago → 1h ago
      sessionFrom = now - EIGHT_HOURS;
      sessionTo = now - ONE_HOUR;
      sessionId = await ctx.db.insert("vendorSessions", {
        vendorId: vendor._id,
        branchId,
        status: "inactive",
        startedAt: sessionFrom,
        endedAt: sessionTo,
      });
    }

    // 4. Find or create products ─────────────────────────────────────
    const existingProducts = await ctx.db
      .query("products")
      .withIndex("byBranch", (q) => q.eq("branchId", branchId))
      .collect();

    const availableProducts = existingProducts
      .filter((p) => p.available)
      .slice(0, 3);

    let productIds: Array<{ id: Id<"products">; name: string; price: number }>;

    if (availableProducts.length >= 3) {
      productIds = availableProducts.map((p) => ({
        id: p._id,
        name: p.name,
        price: p.price,
      }));
    } else {
      // Create a category + 3 sample products
      const existingCategory = await ctx.db
        .query("categories")
        .withIndex("byBranch", (q) => q.eq("branchId", branchId))
        .first();

      const categoryId =
        existingCategory?._id ??
        (await ctx.db.insert("categories", {
          vendorId: vendor._id,
          branchId,
          name: "Seed Category",
          sortOrder: 0,
          active: true,
          menuVisible: false,
          menuOrder: 0,
        }));

      const sampleDefs = [
        { name: "Sample Burger", price: 8500 },
        { name: "Sample Pizza", price: 9500 },
        { name: "Sample Drink", price: 2500 },
      ];

      productIds = [];
      for (const sp of sampleDefs) {
        const prodId = await ctx.db.insert("products", {
          vendorId: vendor._id,
          branchId,
          categoryId,
          name: sp.name,
          price: sp.price,
          available: true,
          stockEnabled: false,
          sortOrder: 0,
          menuVisible: false,
          menuOrder: 0,
        });
        productIds.push({ id: prodId, name: sp.name, price: sp.price });
      }
    }

    const [prodA, prodB, prodC] = productIds;

    // 5. Build order specs with varied items ──────────────────────────
    //
    // 18 orders: 2 created, 2 paid, 2 in_preparation, 2 ready,
    // 2 cancelled, 8 picked_up.
    //
    // _creationTime is server-assigned — all orders land in the same
    // real-time hour. The hourly chart shows one spike, but all other
    // metrics (revenue, top products, avg ticket, avg prep time,
    // status counts, active orders) are fully populated.

    const pickItems = (combo: number): OrderItem[] => {
      switch (combo % 6) {
        case 0: return [mkItem(prodA.id, prodA.name, 2, prodA.price)];
        case 1: return [mkItem(prodB.id, prodB.name, 1, prodB.price)];
        case 2: return [
          mkItem(prodA.id, prodA.name, 1, prodA.price),
          mkItem(prodC.id, prodC.name, 3, prodC.price),
        ];
        case 3: return [mkItem(prodC.id, prodC.name, 4, prodC.price)];
        case 4: return [
          mkItem(prodA.id, prodA.name, 1, prodA.price),
          mkItem(prodB.id, prodB.name, 2, prodB.price),
        ];
        case 5: return [
          mkItem(prodB.id, prodB.name, 2, prodB.price),
          mkItem(prodC.id, prodC.name, 1, prodC.price),
        ];
        default: return [mkItem(prodA.id, prodA.name, 1, prodA.price)];
      }
    };

    const ordersToCreate: OrderSpec[] = [
      // created
      { status: "created", items: pickItems(0), paymentMethod: "cash" },
      { status: "created", items: pickItems(1), paymentMethod: "mercadopago" },
      // paid
      { status: "paid", items: pickItems(2), paymentMethod: "cash" },
      { status: "paid", items: pickItems(3), paymentMethod: "transfer" },
      // in_preparation
      { status: "in_preparation", items: pickItems(0) },
      { status: "in_preparation", items: pickItems(4) },
      // ready
      { status: "ready", items: pickItems(1) },
      { status: "ready", items: pickItems(5) },
      // cancelled
      { status: "cancelled", items: pickItems(2) },
      { status: "cancelled", items: pickItems(3) },
      // picked_up — 5 of 8 have prepTimeMs for avgPrepMs
      { status: "picked_up", items: pickItems(0), prepTimeMs: 5 * 60 * 1000 },
      { status: "picked_up", items: pickItems(1), prepTimeMs: 7 * 60 * 1000 },
      { status: "picked_up", items: pickItems(2), prepTimeMs: 10 * 60 * 1000 },
      { status: "picked_up", items: pickItems(3), prepTimeMs: 12 * 60 * 1000 },
      { status: "picked_up", items: pickItems(4) },
      { status: "picked_up", items: pickItems(5) },
      { status: "picked_up", items: pickItems(4) },
      { status: "picked_up", items: pickItems(5), prepTimeMs: 15 * 60 * 1000 },
    ];

    // 6. Insert orders ────────────────────────────────────────────────
    const nextNum = await getNextSeedOrderNumber(ctx, vendor._id, branchId);
    let orderNumber = nextNum;

    const created: Array<{
      orderId: Id<"orders">;
      status: Doc<"orders">["status"];
      prepTimeMs?: number;
    }> = [];

    for (const spec of ordersToCreate) {
      const totalAmount = spec.items.reduce((s, i) => s + i.subtotal, 0);
      const afterCreated = [
        "paid",
        "in_preparation",
        "ready",
        "picked_up",
      ] as Doc<"orders">["status"][];

      const orderId = await ctx.db.insert("orders", {
        vendorId: vendor._id,
        branchId,
        status: spec.status,
        paymentStatus: afterCreated.includes(spec.status)
          ? "completed"
          : "pending",
        paymentMethod: spec.paymentMethod ?? "cash",
        totalAmount,
        items: spec.items,
        pickupName: `Seed Customer ${orderNumber}`,
        orderNumber,
        prepTimeMs: spec.prepTimeMs,
      });

      created.push({
        orderId,
        status: spec.status,
        prepTimeMs: spec.prepTimeMs,
      });

      orderNumber++;
    }

    // 7. Create order events (artificial timestamps in session window)─
    const baseEventTime = sessionFrom + 60 * 1000; // 1 min into session

    for (let i = 0; i < created.length; i++) {
      const { orderId, status, prepTimeMs } = created[i];
      const offset = i * 3 * 60 * 1000; // 3 min apart
      const t0 = baseEventTime + offset;

      // Always: created event
      await ctx.db.insert("orderEvents", {
        orderId,
        toStatus: "created",
        timestamp: t0,
      });

      const needsPaid =
        status === "paid" ||
        status === "in_preparation" ||
        status === "ready" ||
        status === "picked_up";
      const needsPrep =
        status === "in_preparation" ||
        status === "ready" ||
        status === "picked_up";
      const needsReady = status === "ready" || status === "picked_up";
      const needsPickedUp = status === "picked_up";

      if (needsPaid) {
        await ctx.db.insert("orderEvents", {
          orderId,
          fromStatus: "created",
          toStatus: "paid",
          timestamp: t0 + 30_000,
        });
      }

      if (needsPrep) {
        await ctx.db.insert("orderEvents", {
          orderId,
          fromStatus: "paid",
          toStatus: "in_preparation",
          timestamp: t0 + 60_000,
        });
      }

      if (needsReady) {
        await ctx.db.insert("orderEvents", {
          orderId,
          fromStatus: "in_preparation",
          toStatus: "ready",
          timestamp: t0 + (prepTimeMs ?? 90_000),
        });
      }

      if (needsPickedUp) {
        await ctx.db.insert("orderEvents", {
          orderId,
          fromStatus: "ready",
          toStatus: "picked_up",
          timestamp: t0 + (prepTimeMs ?? 90_000) + 30_000,
        });
      }

      if (status === "cancelled") {
        await ctx.db.insert("orderEvents", {
          orderId,
          fromStatus: "created",
          toStatus: "cancelled",
          timestamp: t0 + 30_000,
        });
      }
    }

    // ── Summary ──────────────────────────────────────────────────────
    const statusBreakdown: Record<string, number> = {};
    for (const spec of ordersToCreate) {
      statusBreakdown[spec.status] =
        (statusBreakdown[spec.status] ?? 0) + 1;
    }

    return {
      vendorId: vendor._id,
      vendorName: vendor.name,
      branchId,
      branchName: branch.name,
      sessionId,
      sessionRange: {
        from: sessionFrom,
        to: sessionTo,
        fromISO: new Date(sessionFrom).toISOString(),
        toISO: new Date(sessionTo).toISOString(),
      },
      totalOrders: ordersToCreate.length,
      statusBreakdown,
      productsUsed: productIds.map((p) => ({ id: p.id, name: p.name })),
      note: "Run `npx convex run seedReports:verify` to inspect the full report.",
    };
  },
});

// ── Verify ─────────────────────────────────────────────────────────────

export const verify = internalQuery({
  args: {
    vendorSlug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const slug = args.vendorSlug ?? "ochomil";
    const vendor = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", slug))
      .first();

    if (vendor === null) {
      return { error: "Vendor 'ochomil' not found. Run the seed first." } as const;
    }

    const branch =
      (await ctx.db
        .query("branches")
        .withIndex("byVendorAndSlug", (q) =>
          q.eq("vendorId", vendor._id).eq("slug", "principal"),
        )
        .first()) ??
      (await ctx.db
        .query("branches")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .first());

    if (branch === null) {
      return { error: "No branch found. Run the seed first." } as const;
    }

    const sessions = await ctx.db
      .query("vendorSessions")
      .withIndex("byBranch", (q) => q.eq("branchId", branch._id))
      .order("desc")
      .collect();

    if (sessions.length === 0) {
      return { error: "No sessions found. Run the seed first." } as const;
    }

    const session = sessions[0];
    const from = session.startedAt;
    const to = session.endedAt ?? Date.now();

    // Call the real sessionReport (public query) via ctx.runQuery.
    // Explicit return type annotation breaks TS circular inference
    // (TS7022/TS7023) when the handler's return references `report`.
    const report: {
      from: number;
      to: number;
      statusCounts: Record<string, number>;
      totalOrders: number;
      activeOrders: number;
      deliveredOrders: number;
      cancelledOrders: number;
      revenue: number;
      deliveryRate: number;
      avgTicket: number;
      topProducts: Array<{ name: string; quantity: number; revenue: number }>;
      recentSales: Array<{ orderNumber: number; name: string; totalAmount: number; at: number }>;
      salesByHour: number[];
      avgPrepMs: number | null;
    } = await ctx.runQuery(api.reports.sessionReport, {
      vendorId: vendor._id,
      branchId: branch._id,
      from,
      to });

    // Cross-check: count orders in window via time-indexed scan
    const totalOrdersInWindow = (
      await ctx.db
        .query("orders")
        .withIndex("byBranchAndTime", (q: any) =>
          q
            .eq("branchId", branch._id)
            .gte("_creationTime", from)
            .lte("_creationTime", to),
        )
        .collect()
    ).length;

    // Build smoke-check flags from report (computed before the return
    // object to avoid TS circular-inference on the handler's return type).
    const checks = {
      hasData: report!.totalOrders > 0,
      hasRevenue: report!.revenue > 0,
      hasTopProducts: (report!.topProducts?.length ?? 0) > 0,
      hasRecentSales: (report!.recentSales?.length ?? 0) > 0,
      hasSalesByHour: (report!.salesByHour ?? []).some((v: number) => v > 0),
      hasAvgPrepMs: report!.avgPrepMs !== null,
      hasCancelledOrders: (report!.cancelledOrders ?? 0) > 0,
      hasActiveOrders: (report!.activeOrders ?? 0) > 0,
    };

    const allPassed = Object.values(checks).every(Boolean);

    return {
      vendor: { id: vendor._id, name: vendor.name },
      branch: { id: branch._id, name: branch.name },
      session: {
        id: session._id,
        from: new Date(from).toISOString(),
        to: new Date(to).toISOString(),
      },
      totalOrdersInWindow,
      report,
      smokeCheck: { ...checks, allPassed },
    };
  },
});

// ── Helpers ─────────────────────────────────────────────────────────────

/**
 * Find the next available order number by scanning existing orders.
 * Bypasses `nextOrderNumber()` (requires auth + patches vendor state).
 */
async function getNextSeedOrderNumber(
  ctx: MutationCtx,
  _vendorId: Id<"vendors">,
  branchId: Id<"branches">,
): Promise<number> {
  const existing = await ctx.db
    .query("orders")
    .withIndex("byBranchAndOrderNumber", (q: any) =>
      q.eq("branchId", branchId),
    )
    .order("desc")
    .first();

    return (existing?.orderNumber ?? 0) + 1;
}

/**
 * Dev helper: delete all dailyStats rows for the seeded vendor/branch.
 * Useful when the report shows partial dailyStats data and you want to
 * force the time-indexed fallback path.
 */
export const clearDailyStats = internalMutation({
  args: {
    vendorSlug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const slug = args.vendorSlug ?? "ochomil";
    const vendor = await ctx.db
      .query("vendors")
      .withIndex("bySlug", (q) => q.eq("slug", slug))
      .first();
    if (vendor === null) throw new Error(`Vendor "${slug}" not found`);

    const branch =
      (await ctx.db
        .query("branches")
        .withIndex("byVendorAndSlug", (q) =>
          q.eq("vendorId", vendor._id).eq("slug", "principal"),
        )
        .first()) ??
      (await ctx.db
        .query("branches")
        .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
        .first());
    if (branch === null) throw new Error("No branch found");

    const rows = await ctx.db
      .query("dailyStats")
      .withIndex("byBranchAndDate", (q) => q.eq("branchId", branch._id))
      .collect();

    let deleted = 0;
    for (const r of rows) {
      await ctx.db.delete("dailyStats", r._id);
      deleted++;
    }

    return { deleted, vendorId: vendor._id, branchId: branch._id };
  },
});
