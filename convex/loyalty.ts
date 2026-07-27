import { query, mutation, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  getAuthUser,
  requireBranchAccess,
  resolveBranchForVendor,
} from "./authHelpers";

/**
 * Resuelve (o crea) la cuenta de fidelización de un cliente para un comercio,
 * identificándolo por userId (cliente logueado) o por teléfono (invitado).
 */
async function getOrCreateAccount(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  opts: { userId?: Id<"users">; phone?: string; name?: string },
): Promise<Doc<"loyaltyAccounts"> | null> {
  if (opts.userId !== undefined) {
    const existing = await ctx.db
      .query("loyaltyAccounts")
      .withIndex("byVendorAndUser", (q) =>
        q.eq("vendorId", vendorId).eq("userId", opts.userId),
      )
      .unique();
    if (existing !== null) return existing;
  }
  const phone = opts.phone?.trim();
  if (opts.userId === undefined && phone) {
    const existing = await ctx.db
      .query("loyaltyAccounts")
      .withIndex("byVendorAndPhone", (q) =>
        q.eq("vendorId", vendorId).eq("phone", phone),
      )
      .unique();
    if (existing !== null) return existing;
  }
  if (opts.userId === undefined && !phone) return null;

  const id = await ctx.db.insert("loyaltyAccounts", {
    vendorId,
    userId: opts.userId,
    phone: opts.userId === undefined ? phone : undefined,
    name: opts.name,
    points: 0,
    visits: 0,
    totalSpent: 0,
  });
  return await ctx.db.get(id);
}

/**
 * Acumula puntos al cerrar un pedido (llamado desde orders.transition cuando el
 * pedido llega por primera vez a un bucket terminal positivo).
 */
export const accrueForOrder = internalMutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (order === null) return;
    const vendor = await ctx.db.get(order.vendorId);
    if (vendor === null || !vendor.config.loyaltyEnabled) return;

    const account = await getOrCreateAccount(ctx, order.vendorId, {
      userId: order.customerId ?? undefined,
      phone: order.customerPhone ?? order.guestPhone ?? undefined,
      name: order.customerName ?? order.pickupName,
    });
    if (account === null) return;

    const rate = vendor.config.loyaltyPointsPerCurrency ?? 0.01;
    const earned = Math.floor(order.totalAmount * rate);

    await ctx.db.patch(account._id, {
      points: account.points + earned,
      visits: account.visits + 1,
      totalSpent: account.totalSpent + order.totalAmount,
      lastVisitAt: Date.now(),
    });
    if (earned > 0) {
      await ctx.db.insert("loyaltyTransactions", {
        vendorId: order.vendorId,
        accountId: account._id,
        orderId: order._id,
        type: "earn",
        points: earned,
        createdAt: Date.now(),
      });
    }
  },
});

/** Consulta la cuenta de fidelización del cliente por teléfono o usuario. */
export const getAccountForCustomer = query({
  args: {
    vendorId: v.id("vendors"),
    phone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (vendor === null || !vendor.config.loyaltyEnabled) return null;

    const auth = await getAuthUser(ctx);
    if (auth !== null) {
      const byUser = await ctx.db
        .query("loyaltyAccounts")
        .withIndex("byVendorAndUser", (q) =>
          q.eq("vendorId", args.vendorId).eq("userId", auth.user._id),
        )
        .unique();
      if (byUser !== null) {
        return {
          points: byUser.points,
          visits: byUser.visits,
          redeemValue: vendor.config.loyaltyRedeemValue ?? 1,
        };
      }
    }
    const phone = args.phone?.trim();
    if (phone) {
      const byPhone = await ctx.db
        .query("loyaltyAccounts")
        .withIndex("byVendorAndPhone", (q) =>
          q.eq("vendorId", args.vendorId).eq("phone", phone),
        )
        .unique();
      if (byPhone !== null) {
        return {
          points: byPhone.points,
          visits: byPhone.visits,
          redeemValue: vendor.config.loyaltyRedeemValue ?? 1,
        };
      }
    }
    return { points: 0, visits: 0, redeemValue: vendor.config.loyaltyRedeemValue ?? 1 };
  },
});

/** Lista las cuentas de fidelización de un comercio (dashboard). */
export const listAccounts = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const branch = await resolveBranchForVendor(ctx, args.vendorId, undefined);
    if (branch !== null) {
      await requireBranchAccess(ctx, branch._id, "reports.view");
    }
    const accounts = await ctx.db
      .query("loyaltyAccounts")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
    return accounts.sort((a, b) => b.points - a.points);
  },
});

/**
 * Canje de puntos por parte del staff (caja). Descuenta puntos de la cuenta y
 * devuelve el valor monetario equivalente para aplicar al pedido.
 */
export const redeemPoints = mutation({
  args: {
    accountId: v.id("loyaltyAccounts"),
    points: v.number(),
    orderId: v.optional(v.id("orders")),
  },
  handler: async (ctx, args) => {
    const account = await ctx.db.get(args.accountId);
    if (account === null) throw new Error("Cuenta no encontrada");
    const branch = await resolveBranchForVendor(ctx, account.vendorId, undefined);
    if (branch !== null) {
      await requireBranchAccess(ctx, branch._id, "orders.manage");
    }
    if (args.points <= 0) throw new Error("Ingresá una cantidad válida");
    if (args.points > account.points) {
      throw new Error("Puntos insuficientes");
    }
    const vendor = await ctx.db.get(account.vendorId);
    const redeemValue = vendor?.config.loyaltyRedeemValue ?? 1;
    const value = Math.round(args.points * redeemValue);

    await ctx.db.patch(args.accountId, {
      points: account.points - args.points,
    });
    await ctx.db.insert("loyaltyTransactions", {
      vendorId: account.vendorId,
      accountId: args.accountId,
      orderId: args.orderId,
      type: "redeem",
      points: -args.points,
      createdAt: Date.now(),
    });
    return { value };
  },
});

/** Ajuste manual de puntos por parte del staff. */
export const adjustPoints = mutation({
  args: {
    accountId: v.id("loyaltyAccounts"),
    points: v.number(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const account = await ctx.db.get(args.accountId);
    if (account === null) throw new Error("Cuenta no encontrada");
    const branch = await resolveBranchForVendor(ctx, account.vendorId, undefined);
    if (branch !== null) {
      await requireBranchAccess(ctx, branch._id, "settings.manage");
    }
    await ctx.db.patch(args.accountId, {
      points: Math.max(0, account.points + args.points),
    });
    await ctx.db.insert("loyaltyTransactions", {
      vendorId: account.vendorId,
      accountId: args.accountId,
      type: "adjust",
      points: args.points,
      createdAt: Date.now(),
    });
  },
});
