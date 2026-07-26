import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  requireBranchAccess,
  requirePermission,
  resolveBranchForVendor,
} from "./authHelpers";

/**
 * Registra un pago (parcial o total) de una orden, soportando división de
 * cuenta (split por persona/ítem) y propina asignada a un garzón. Cuando la
 * suma de pagos alcanza el total, marca la orden como pagada.
 */
export const recordPayment = mutation({
  args: {
    orderId: v.id("orders"),
    amount: v.number(),
    tipAmount: v.optional(v.number()),
    method: v.string(),
    garzonStaffId: v.optional(v.id("staff")),
    splitLabel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (order === null) throw new Error("Pedido no encontrado");

    const branch = await resolveBranchForVendor(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const { user } =
      branch !== null
        ? await requireBranchAccess(ctx, branch._id, "orders.manage")
        : await requirePermission(ctx, order.vendorId, "orders.manage");

    if (args.amount < 0) throw new Error("Monto inválido");

    await ctx.db.insert("orderPayments", {
      vendorId: order.vendorId,
      branchId: order.branchId,
      orderId: args.orderId,
      amount: args.amount,
      tipAmount: args.tipAmount,
      method: args.method,
      garzonStaffId: args.garzonStaffId,
      splitLabel: args.splitLabel,
      createdBy: user._id,
      createdAt: Date.now(),
    });

    // Si el acumulado cubre el total, marcar la orden como pagada.
    const payments = await ctx.db
      .query("orderPayments")
      .withIndex("byOrder", (q) => q.eq("orderId", args.orderId))
      .collect();
    const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
    if (totalPaid >= order.totalAmount && order.paymentStatus !== "completed") {
      await ctx.db.patch(args.orderId, { paymentStatus: "completed" });
    }
  },
});

export const listByOrder = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const payments = await ctx.db
      .query("orderPayments")
      .withIndex("byOrder", (q) => q.eq("orderId", args.orderId))
      .collect();
    return payments.sort((a, b) => a.createdAt - b.createdAt);
  },
});

/**
 * Reporte de propinas por garzón dentro de un rango (epoch ms). Devuelve el
 * total de propina acumulado por cada miembro del staff que atendió.
 */
export const tipsByGarzon = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    from: v.number(),
    to: v.number(),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "reports.view");

    const payments = await ctx.db
      .query("orderPayments")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();

    const byStaff = new Map<
      string,
      { staffId: Id<"staff"> | null; tips: number; count: number }
    >();
    let unassigned = 0;

    for (const p of payments) {
      if (p.createdAt < args.from || p.createdAt > args.to) continue;
      if (args.branchId !== undefined && p.branchId !== args.branchId) continue;
      const tip = p.tipAmount ?? 0;
      if (tip <= 0) continue;
      if (p.garzonStaffId === undefined) {
        unassigned += tip;
        continue;
      }
      const key = p.garzonStaffId;
      const cur = byStaff.get(key) ?? {
        staffId: p.garzonStaffId,
        tips: 0,
        count: 0,
      };
      cur.tips += tip;
      cur.count += 1;
      byStaff.set(key, cur);
    }

    const rows = await Promise.all(
      Array.from(byStaff.values()).map(async (r) => {
        const staff = r.staffId ? await ctx.db.get(r.staffId) : null;
        const staffUser = staff ? await ctx.db.get(staff.userId) : null;
        return {
          staffId: r.staffId,
          name: staffUser?.name ?? staffUser?.email ?? "Staff",
          tips: r.tips,
          count: r.count,
        };
      }),
    );

    rows.sort((a, b) => b.tips - a.tips);
    return { rows, unassigned };
  },
});
