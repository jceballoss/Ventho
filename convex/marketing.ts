import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requirePermission } from "./authHelpers";

// ─── Segmentación de audiencia ───────────────────────────────

const segmentValidator = v.object({
  type: v.union(
    v.literal("all"),
    v.literal("frequency"),
    v.literal("avg_ticket"),
    v.literal("consumption"),
  ),
  minVisits: v.optional(v.number()),
  minAvgTicket: v.optional(v.number()),
  minTotalSpent: v.optional(v.number()),
});

type Segment = {
  type: "all" | "frequency" | "avg_ticket" | "consumption";
  minVisits?: number;
  minAvgTicket?: number;
  minTotalSpent?: number;
};

/** Pura: decide si una cuenta de fidelización entra en el segmento. */
function matchesSegment(account: Doc<"loyaltyAccounts">, segment: Segment): boolean {
  switch (segment.type) {
    case "all":
      return true;
    case "frequency":
      return account.visits >= (segment.minVisits ?? 0);
    case "avg_ticket": {
      const avg = account.visits > 0 ? account.totalSpent / account.visits : 0;
      return avg >= (segment.minAvgTicket ?? 0);
    }
    case "consumption":
      return account.totalSpent >= (segment.minTotalSpent ?? 0);
    default:
      return false;
  }
}

async function audienceForSegment(
  ctx: QueryCtx,
  vendorId: Id<"vendors">,
  segment: Segment,
): Promise<Doc<"loyaltyAccounts">[]> {
  const accounts = await ctx.db
    .query("loyaltyAccounts")
    .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
    .collect();
  return accounts.filter((a) => matchesSegment(a, segment));
}

// ─── Cupones ─────────────────────────────────────────────────

export const listCoupons = query({
  args: { vendorId: v.id("vendors"), branchId: v.optional(v.id("branches")) },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "promotions.manage");
    const coupons = await ctx.db
      .query("coupons")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
    return coupons.sort((a, b) => b._creationTime - a._creationTime);
  },
});

export const createCoupon = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    code: v.string(),
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    usageLimit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "promotions.manage");
    const code = args.code.trim().toUpperCase();
    if (!code) throw new Error("Ingresá un código");
    if (args.discountValue <= 0) throw new Error("El descuento debe ser mayor a 0");

    const existing = await ctx.db
      .query("coupons")
      .withIndex("byVendorAndCode", (q) =>
        q.eq("vendorId", args.vendorId).eq("code", code),
      )
      .unique();
    if (existing !== null) throw new Error("Ya existe un cupón con ese código");

    return await ctx.db.insert("coupons", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      code,
      discountType: args.discountType,
      discountValue: args.discountValue,
      active: true,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      usageLimit: args.usageLimit,
      redeemedCount: 0,
    });
  },
});

export const updateCoupon = mutation({
  args: {
    couponId: v.id("coupons"),
    active: v.optional(v.boolean()),
    discountValue: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    usageLimit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const coupon = await ctx.db.get(args.couponId);
    if (coupon === null) throw new Error("Cupón no encontrado");
    await requirePermission(ctx, coupon.vendorId, "promotions.manage");
    const { couponId, ...rest } = args;
    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(rest)) {
      if (val !== undefined) patch[k] = val;
    }
    await ctx.db.patch(couponId, patch);
  },
});

/**
 * Valida un cupón para un subtotal dado y devuelve el descuento calculado.
 * Es una query pública: el checkout la usa para previsualizar el descuento.
 */
export const validateCoupon = query({
  args: {
    vendorId: v.id("vendors"),
    code: v.string(),
    subtotal: v.number(),
  },
  handler: async (ctx, args) => {
    const code = args.code.trim().toUpperCase();
    const coupon = await ctx.db
      .query("coupons")
      .withIndex("byVendorAndCode", (q) =>
        q.eq("vendorId", args.vendorId).eq("code", code),
      )
      .unique();

    if (coupon === null || !coupon.active) {
      return { valid: false as const, reason: "Cupón inválido" };
    }
    const now = Date.now();
    if (coupon.startsAt !== undefined && now < coupon.startsAt) {
      return { valid: false as const, reason: "El cupón aún no está vigente" };
    }
    if (coupon.endsAt !== undefined && now > coupon.endsAt) {
      return { valid: false as const, reason: "El cupón expiró" };
    }
    if (
      coupon.usageLimit !== undefined &&
      coupon.redeemedCount >= coupon.usageLimit
    ) {
      return { valid: false as const, reason: "El cupón alcanzó su límite de uso" };
    }

    const discount =
      coupon.discountType === "percentage"
        ? Math.round((args.subtotal * coupon.discountValue) / 100)
        : Math.min(coupon.discountValue, args.subtotal);

    return {
      valid: true as const,
      couponId: coupon._id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discount,
    };
  },
});

// ─── Campañas ────────────────────────────────────────────────

export const listCampaigns = query({
  args: { vendorId: v.id("vendors"), branchId: v.optional(v.id("branches")) },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "promotions.manage");
    const campaigns = await ctx.db
      .query("campaigns")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
    return campaigns.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/** Previsualiza cuántos clientes alcanzaría un segmento. */
export const previewAudience = query({
  args: { vendorId: v.id("vendors"), segment: segmentValidator },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "promotions.manage");
    const audience = await audienceForSegment(ctx, args.vendorId, args.segment);
    return { count: audience.length };
  },
});

export const createCampaign = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    message: v.string(),
    channels: v.array(v.string()),
    segment: segmentValidator,
    scheduledAt: v.optional(v.number()),
    couponId: v.optional(v.id("coupons")),
  },
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.vendorId,
      "promotions.manage",
    );
    if (!args.name.trim()) throw new Error("Ingresá un nombre");
    if (!args.message.trim()) throw new Error("Ingresá un mensaje");
    if (args.channels.length === 0) throw new Error("Elegí al menos un canal");

    const campaignId = await ctx.db.insert("campaigns", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      name: args.name.trim(),
      message: args.message.trim(),
      channels: args.channels,
      segment: args.segment,
      scheduledAt: args.scheduledAt,
      status: args.scheduledAt !== undefined ? "scheduled" : "draft",
      couponId: args.couponId,
      createdBy: user._id,
      createdAt: Date.now(),
    });

    // Ligar el cupón a la campaña para medir conversiones.
    if (args.couponId) {
      await ctx.db.patch(args.couponId, { campaignId });
    }
    return campaignId;
  },
});

/**
 * Envía una campaña: resuelve la audiencia según el segmento, crea los
 * destinatarios y entrega por los canales elegidos. In-app se entrega como
 * notificación real; WhatsApp/SMS quedan como stub (marcados como enviados).
 */
export const sendCampaign = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get(args.campaignId);
    if (campaign === null) throw new Error("Campaña no encontrada");
    await requirePermission(ctx, campaign.vendorId, "promotions.manage");
    if (campaign.status === "sent") {
      throw new Error("La campaña ya fue enviada");
    }

    const audience = await audienceForSegment(
      ctx,
      campaign.vendorId,
      campaign.segment as Segment,
    );

    let delivered = 0;
    for (const account of audience) {
      for (const channel of campaign.channels) {
        await ctx.db.insert("campaignRecipients", {
          campaignId: args.campaignId,
          vendorId: campaign.vendorId,
          userId: account.userId,
          phone: account.phone,
          channel,
          status: "sent",
          sentAt: Date.now(),
        });

        // Entrega real solo para in-app cuando hay usuario asociado.
        if (channel === "in_app" && account.userId) {
          await ctx.db.insert("notifications", {
            userId: account.userId,
            type: "in_app",
            title: campaign.name,
            body: campaign.message,
            status: "pending",
            retryCount: 0,
            metadata: JSON.stringify({ campaignId: args.campaignId }),
          });
        }
        delivered += 1;
      }
    }

    await ctx.db.patch(args.campaignId, {
      status: "sent",
      sentAt: Date.now(),
      recipientsCount: delivered,
      conversionsCount: campaign.conversionsCount ?? 0,
    });

    return { recipients: delivered, audience: audience.length };
  },
});

export const deleteCampaign = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get(args.campaignId);
    if (campaign === null) return;
    await requirePermission(ctx, campaign.vendorId, "promotions.manage");
    const recipients = await ctx.db
      .query("campaignRecipients")
      .withIndex("byCampaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();
    for (const r of recipients) await ctx.db.delete(r._id);
    await ctx.db.delete(args.campaignId);
  },
});
