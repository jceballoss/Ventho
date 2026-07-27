import { query, mutation, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { buildPromotionResolver } from "./promotions";
import {
  getAuthUser,
  requireBranchAccess,
  requirePermission,
  resolveBranchForVendor,
} from "./authHelpers";
import {
  ensureStages,
  loadStages,
  initialStage,
  allowedNextStages,
  cancellationStage,
  stageForBucket,
} from "./orderStages";

/**
 * Resuelve la etapa inicial (EtapaCicloOrden) para una orden nueva, sembrando
 * la plantilla por defecto si el comercio aún no tiene etapas configuradas.
 */
async function resolveInitialStage(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  branchId?: Id<"branches">,
): Promise<{ stageId: Id<"orderStages">; stageName: string } | null> {
  const stages = await ensureStages(ctx, vendorId, branchId);
  const stage = initialStage(stages);
  if (stage === null) return null;
  return { stageId: stage._id, stageName: stage.name };
}

/**
 * Descuenta insumos (receta/BOM) y stock del producto al entrar a una etapa
 * marcada con `consumesInventory`. Idempotencia: se llama una sola vez por
 * transición hacia una etapa consumidora. Registra movimientos de inventario.
 */
async function applyInventoryConsumption(
  ctx: MutationCtx,
  order: Doc<"orders">,
  actorId?: Id<"users">,
): Promise<void> {
  for (const item of order.items) {
    // Descontar stock del producto si está habilitado.
    const product = await ctx.db.get(item.productId);
    if (
      product !== null &&
      product.stockEnabled &&
      product.currentStock !== undefined
    ) {
      await ctx.db.patch(product._id, {
        currentStock: Math.max(0, product.currentStock - item.quantity),
      });
    }

    // Descontar insumos según la receta (BOM).
    const bom = await ctx.db
      .query("productIngredients")
      .withIndex("byProduct", (q) => q.eq("productId", item.productId))
      .collect();
    for (const line of bom) {
      const ingredient = await ctx.db.get(line.ingredientId);
      if (ingredient === null) continue;
      const consumed = line.quantity * item.quantity;
      await ctx.db.patch(ingredient._id, {
        currentQuantity: ingredient.currentQuantity - consumed,
      });
      await ctx.db.insert("inventoryMovements", {
        vendorId: order.vendorId,
        branchId: order.branchId,
        ingredientId: ingredient._id,
        type: "consumption",
        quantity: -consumed,
        reason: `Pedido #${order.orderNumber}`,
        orderId: order._id,
        createdBy: actorId,
        createdAt: Date.now(),
      });
    }
  }
}

type OrderItemInput = {
  productId: Id<"products">;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  notes?: string;
  // Ids of the selected options (across all groups of the product). The server
  // resolves these to authoritative price deltas + names; client values are
  // never trusted for pricing.
  selectedOptionIds?: Id<"options">[];
};

type OrderItemStored = {
  productId: Id<"products">;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  notes?: string;
  options?: { groupName: string; optionName: string; priceDelta: number }[];
};

/**
 * Validate availability/stock for every item and recompute unit prices on the
 * server, applying any active promotion + selected option deltas. The
 * client-supplied price is ignored: prices come from the product record +
 * promotion resolver + option records so they cannot be tampered with. Also
 * enforces each group's required / min / max selection rules. Returns
 * server-authoritative items + total.
 */
async function validateAndPriceItems(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  items: OrderItemInput[],
  branchId?: Id<"branches">,
): Promise<{ validatedItems: OrderItemStored[]; totalAmount: number }> {
  const resolver = await buildPromotionResolver(ctx, vendorId, Date.now(), branchId);
  const validatedItems: OrderItemStored[] = [];
  for (const item of items) {
    const product = await ctx.db.get(item.productId);
    if (product === null) {
      throw new Error(`Product ${item.productId} not found`);
    }
    if (!product.available) {
      throw new Error(`Product "${item.productName}" is not available`);
    }
    if (
      product.stockEnabled &&
      product.currentStock !== undefined &&
      product.currentStock < item.quantity
    ) {
      throw new Error(`Not enough stock for "${item.productName}"`);
    }
    const applied = resolver.forProduct(product);
    const basePrice = applied ? applied.discountedPrice : product.price;

    const { options, deltaTotal } = await resolveItemOptions(
      ctx,
      product._id,
      product.name,
      item.selectedOptionIds ?? [],
    );

    const unitPrice = basePrice + deltaTotal;
    validatedItems.push({
      productId: item.productId,
      productName: product.name,
      quantity: item.quantity,
      unitPrice,
      subtotal: unitPrice * item.quantity,
      notes: item.notes,
      options: options.length > 0 ? options : undefined,
    });
  }
  const totalAmount = validatedItems.reduce((sum, i) => sum + i.subtotal, 0);
  return { validatedItems, totalAmount };
}

/**
 * Resolve the selected option ids for one product to authoritative denormalized
 * options + price delta, enforcing that each option belongs to the product, is
 * available, and that every group's required / min / max rules are satisfied.
 */
async function resolveItemOptions(
  ctx: MutationCtx,
  productId: Id<"products">,
  productName: string,
  selectedOptionIds: Id<"options">[],
): Promise<{
  options: { groupName: string; optionName: string; priceDelta: number }[];
  deltaTotal: number;
}> {
  // Load the product's groups + options once.
  const groups = await ctx.db
    .query("optionGroups")
    .withIndex("byProduct", (q) => q.eq("productId", productId))
    .collect();
  groups.sort((a, b) => a.sortOrder - b.sortOrder);

  const selectedSet = new Set(selectedOptionIds.map((id) => id.toString()));
  const resolved: {
    groupName: string;
    optionName: string;
    priceDelta: number;
    sortOrder: number;
  }[] = [];
  let deltaTotal = 0;

  for (const group of groups) {
    const groupOptions = await ctx.db
      .query("options")
      .withIndex("byGroup", (q) => q.eq("groupId", group._id))
      .collect();
    const chosen = groupOptions.filter((o) => selectedSet.has(o._id.toString()));

    for (const option of chosen) {
      if (!option.available) {
        throw new Error(
          `La opción "${option.name}" de "${productName}" no está disponible`,
        );
      }
    }

    const count = chosen.length;
    if (group.selectionType === "single") {
      if (group.required && count !== 1) {
        throw new Error(
          `Selecciona una opción de "${group.name}" en "${productName}"`,
        );
      }
      if (count > 1) {
        throw new Error(`Solo puedes elegir una opción de "${group.name}"`);
      }
    } else {
      const min = group.minSelect ?? (group.required ? 1 : 0);
      const max = group.maxSelect;
      if (count < min) {
        throw new Error(
          `Selecciona al menos ${min} en "${group.name}" de "${productName}"`,
        );
      }
      if (max !== undefined && count > max) {
        throw new Error(
          `Selecciona como máximo ${max} en "${group.name}" de "${productName}"`,
        );
      }
    }

    for (const option of chosen) {
      deltaTotal += option.priceDelta;
      resolved.push({
        groupName: group.name,
        optionName: option.name,
        priceDelta: option.priceDelta,
        sortOrder: group.sortOrder * 1000 + option.sortOrder,
      });
    }
  }

  resolved.sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    options: resolved.map(({ groupName, optionName, priceDelta }) => ({
      groupName,
      optionName,
      priceDelta,
    })),
    deltaTotal,
  };
}

/**
 * Atomically increment and return the next order number for a branch or vendor.
 * When branchId is provided, uses branch.lastOrderNumber and patches the branch.
 * Otherwise falls back to vendor.lastOrderNumber.
 */
async function nextOrderNumber(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  branchId: Id<"branches"> | undefined,
): Promise<number> {
  if (branchId !== undefined) {
    const branch = await ctx.db.get(branchId);
    if (branch === null) throw new Error("Branch not found");
    const orderNumber = (branch.lastOrderNumber ?? 0) + 1;
    await ctx.db.patch(branchId, { lastOrderNumber: orderNumber });
    return orderNumber;
  }
  const vendor = await ctx.db.get(vendorId);
  if (vendor === null) throw new Error("Vendor not found");
  const orderNumber = (vendor.lastOrderNumber ?? 0) + 1;
  await ctx.db.patch(vendorId, { lastOrderNumber: orderNumber });
  return orderNumber;
}

const orderItemsValidator = v.array(
  v.object({
    productId: v.id("products"),
    productName: v.string(),
    quantity: v.number(),
    unitPrice: v.number(),
    subtotal: v.number(),
    notes: v.optional(v.string()),
    selectedOptionIds: v.optional(v.array(v.id("options"))),
  }),
);

export const placeOrder = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    items: orderItemsValidator,
    pickupName: v.string(),
    customerPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    paymentMethod: v.optional(v.string()),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      throw new Error("Not authenticated");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("byExternalId", (q) => q.eq("externalId", identity.tokenIdentifier))
      .unique();

    if (user === null) {
      throw new Error("User not found");
    }

    // Verify vendor exists and is active
    const vendor = await ctx.db.get(args.vendorId);
    if (vendor === null || !vendor.active) {
      throw new Error("Vendor not found or inactive");
    }

    const paymentMethod = args.paymentMethod ?? "cash";
    const paymentMode = vendor.config.paymentMode ?? "pay_after";

    // Session gate: required for cash, bypassed for mercado pago pay_first
    if (paymentMethod !== "mercadopago" || paymentMode !== "pay_first") {
      const activeSession =
        args.branchId !== undefined
          ? await ctx.db
              .query("vendorSessions")
              .withIndex("byBranchAndStatus", (q) =>
                q.eq("branchId", args.branchId).eq("status", "active"),
              )
              .first()
          : await ctx.db
              .query("vendorSessions")
              .withIndex("byVendorAndStatus", (q) =>
                q.eq("vendorId", args.vendorId).eq("status", "active"),
              )
              .first();
      if (activeSession === null) {
        throw new Error("El negocio no está recibiendo pedidos en este momento");
      }
    }

    // Validate availability/stock and recompute prices server-side (promotions)
    const { validatedItems, totalAmount } = await validateAndPriceItems(
      ctx,
      args.vendorId,
      args.items,
      args.branchId,
    );

    // Atomically increment order number (branch-scoped when branchId present)
    const orderNumber = await nextOrderNumber(ctx, args.vendorId, args.branchId);
    const stage = await resolveInitialStage(ctx, args.vendorId, args.branchId);

    // Create order
    const orderId = await ctx.db.insert("orders", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      customerId: user._id,
      customerName: user.name,
      customerPhone: args.customerPhone,
      status: "created",
      stageId: stage?.stageId,
      paymentStatus: "pending",
      paymentMethod,
      paymentId: undefined,
      totalAmount,
      items: validatedItems,
      note: args.note,
      pickupName: args.pickupName,
      orderNumber,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });

    // Create initial order event
    await ctx.db.insert("orderEvents", {
      orderId,
      fromStatus: undefined,
      toStatus: "created",
      stageId: stage?.stageId,
      stageName: stage?.stageName,
      actorId: user._id,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats — track order creation
    await ctx.runMutation(internal.dailyStats.incrementCreation, {
      vendorId: args.vendorId,
      branchId: args.branchId,
      orderCreationTime: Date.now(),
    });

    // Enqueue notification for vendor owner
    await ctx.runMutation(internal.notifications.enqueue, {
      userId: vendor.ownerId,
      orderId,
      type: "in_app",
      title: "Nuevo pedido",
      body: `Pedido #${orderNumber} de ${args.pickupName}`,
    });

    return { orderId, orderNumber };
  },
});

export const placeGuestOrder = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    items: orderItemsValidator,
    pickupName: v.string(),
    customerPhone: v.optional(v.string()),
    guestPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    paymentMethod: v.optional(v.string()),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // Verify vendor exists and is active
    const vendor = await ctx.db.get(args.vendorId);
    if (vendor === null || !vendor.active) {
      throw new Error("Vendor not found or inactive");
    }

    const paymentMethod = args.paymentMethod ?? "cash";
    const paymentMode = vendor.config.paymentMode ?? "pay_after";

    // Session gate: required for cash, bypassed for mercado pago pay_first
    if (paymentMethod !== "mercadopago" || paymentMode !== "pay_first") {
      const activeSession =
        args.branchId !== undefined
          ? await ctx.db
              .query("vendorSessions")
              .withIndex("byBranchAndStatus", (q) =>
                q.eq("branchId", args.branchId).eq("status", "active"),
              )
              .first()
          : await ctx.db
              .query("vendorSessions")
              .withIndex("byVendorAndStatus", (q) =>
                q.eq("vendorId", args.vendorId).eq("status", "active"),
              )
              .first();
      if (activeSession === null) {
        throw new Error("El negocio no está recibiendo pedidos en este momento");
      }
    }

    // Validate availability/stock and recompute prices server-side (promotions)
    const { validatedItems, totalAmount } = await validateAndPriceItems(
      ctx,
      args.vendorId,
      args.items,
      args.branchId,
    );

    // Atomically increment order number (branch-scoped when branchId present)
    const orderNumber = await nextOrderNumber(ctx, args.vendorId, args.branchId);
    const stage = await resolveInitialStage(ctx, args.vendorId, args.branchId);

    // Create order (guest — no user reference)
    const orderId = await ctx.db.insert("orders", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      customerId: undefined,
      customerName: args.pickupName,
      customerPhone: args.customerPhone,
      guestPhone: args.guestPhone,
      status: "created",
      stageId: stage?.stageId,
      paymentStatus: "pending",
      paymentMethod,
      paymentId: undefined,
      totalAmount,
      items: validatedItems,
      note: args.note,
      pickupName: args.pickupName,
      orderNumber,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });

    // Create initial order event (no actorId — guest)
    await ctx.db.insert("orderEvents", {
      orderId,
      fromStatus: undefined,
      toStatus: "created",
      stageId: stage?.stageId,
      stageName: stage?.stageName,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats — track order creation
    await ctx.runMutation(internal.dailyStats.incrementCreation, {
      vendorId: args.vendorId,
      branchId: args.branchId,
      orderCreationTime: Date.now(),
    });

    // Enqueue notification for vendor owner
    await ctx.runMutation(internal.notifications.enqueue, {
      userId: vendor.ownerId,
      orderId,
      type: "in_app",
      title: "Nuevo pedido",
      body: `Pedido #${orderNumber} de ${args.pickupName}`,
    });

    return { orderId, orderNumber };
  },
});

/**
 * Staff-created order from the order board (phone / walk-in / on-the-fly).
 * Skips the active vendor-session gate so staff can load orders when the
 * public menu is closed. Does not auto-mark as paid.
 */
export const createManual = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    items: orderItemsValidator,
    pickupName: v.string(),
    customerPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    paymentMethod: v.optional(
      v.union(
        v.literal("cash"),
        v.literal("mercadopago"),
        v.literal("transfer"),
      ),
    ),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
    couponCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!args.pickupName.trim()) {
      throw new Error("El nombre para retirar es obligatorio");
    }
    if (args.items.length === 0) {
      throw new Error("El pedido debe tener al menos un ítem");
    }

    const branch = await resolveBranchForVendor(
      ctx,
      args.vendorId,
      args.branchId,
    );
    if (branch === null) {
      throw new Error("Branch not found");
    }

    const { user } = await requireBranchAccess(
      ctx,
      branch._id,
      "orders.manage",
    );

    if (args.tableSessionId !== undefined) {
      const session = await ctx.db.get(args.tableSessionId);
      if (
        session === null ||
        session.status !== "active" ||
        session.vendorId !== args.vendorId ||
        (session.branchId !== undefined && session.branchId !== branch._id)
      ) {
        throw new Error("Sesión de mesa no válida");
      }
    }

    const { validatedItems, totalAmount } = await validateAndPriceItems(
      ctx,
      args.vendorId,
      args.items,
      branch._id,
    );

    const orderNumber = await nextOrderNumber(ctx, args.vendorId, branch._id);
    const paymentMethod = args.paymentMethod ?? "cash";
    const pickupName = args.pickupName.trim();
    const stage = await resolveInitialStage(ctx, args.vendorId, branch._id);

    // Aplicar cupón (si corresponde): valida, calcula descuento, registra
    // la redención y suma la conversión a la campaña ligada.
    let finalTotal = totalAmount;
    let discountAmount: number | undefined;
    let appliedCode: string | undefined;
    if (args.couponCode && args.couponCode.trim()) {
      const code = args.couponCode.trim().toUpperCase();
      const coupon = await ctx.db
        .query("coupons")
        .withIndex("byVendorAndCode", (q) =>
          q.eq("vendorId", args.vendorId).eq("code", code),
        )
        .unique();
      const now = Date.now();
      const usable =
        coupon !== null &&
        coupon.active &&
        (coupon.startsAt === undefined || now >= coupon.startsAt) &&
        (coupon.endsAt === undefined || now <= coupon.endsAt) &&
        (coupon.usageLimit === undefined ||
          coupon.redeemedCount < coupon.usageLimit);
      if (!usable || coupon === null) {
        throw new Error("Cupón inválido o expirado");
      }
      const d =
        coupon.discountType === "percentage"
          ? Math.round((totalAmount * coupon.discountValue) / 100)
          : Math.min(coupon.discountValue, totalAmount);
      discountAmount = d;
      appliedCode = coupon.code;
      finalTotal = Math.max(0, totalAmount - d);
      await ctx.db.patch(coupon._id, {
        redeemedCount: coupon.redeemedCount + 1,
      });
      if (coupon.campaignId) {
        const campaign = await ctx.db.get(coupon.campaignId);
        if (campaign !== null) {
          await ctx.db.patch(coupon.campaignId, {
            conversionsCount: (campaign.conversionsCount ?? 0) + 1,
          });
        }
      }
    }

    const orderId = await ctx.db.insert("orders", {
      vendorId: args.vendorId,
      branchId: branch._id,
      customerId: undefined,
      customerName: pickupName,
      customerPhone: args.customerPhone,
      status: "created",
      stageId: stage?.stageId,
      paymentStatus: "pending",
      paymentMethod,
      paymentId: undefined,
      totalAmount: finalTotal,
      couponCode: appliedCode,
      discountAmount,
      items: validatedItems,
      note: args.note,
      pickupName,
      orderNumber,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });

    await ctx.db.insert("orderEvents", {
      orderId,
      fromStatus: undefined,
      toStatus: "created",
      stageId: stage?.stageId,
      stageName: stage?.stageName,
      actorId: user._id,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats — track order creation
    await ctx.runMutation(internal.dailyStats.incrementCreation, {
      vendorId: args.vendorId,
      branchId: branch._id,
      orderCreationTime: Date.now(),
    });

    return { orderId, orderNumber };
  },
});

/**
 * Catalog for the manual-order form: menu-visible + available products,
 * with promo pricing and a hasOptions flag. Does not require an active
 * vendor session.
 */
export const getManualOrderCatalog = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const branch = await resolveBranchForVendor(
      ctx,
      args.vendorId,
      args.branchId,
    );
    if (branch === null) {
      throw new Error("Branch not found");
    }

    await requireBranchAccess(ctx, branch._id, "orders.manage");

    const categories = await ctx.db
      .query("categories")
      .withIndex("byBranch", (q) => q.eq("branchId", branch._id))
      .filter((q) => q.eq(q.field("menuVisible"), true))
      .collect();

    categories.sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

    const resolver = await buildPromotionResolver(
      ctx,
      args.vendorId,
      Date.now(),
      branch._id,
    );

    const categoriesWithProducts = await Promise.all(
      categories.map(async (category) => {
        const products = await ctx.db
          .query("products")
          .withIndex("byBranchAndCategory", (q) =>
            q.eq("branchId", branch._id).eq("categoryId", category._id),
          )
          .filter((q) =>
            q.and(
              q.eq(q.field("menuVisible"), true),
              q.eq(q.field("available"), true),
            ),
          )
          .collect();

        products.sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0));

        const enriched = await Promise.all(
          products.map(async (product) => {
            const optionGroup = await ctx.db
              .query("optionGroups")
              .withIndex("byProduct", (q) => q.eq("productId", product._id))
              .first();
            const applied = resolver.forProduct(product);
            const imageUrl = product.imageStorageId
              ? await ctx.storage.getUrl(product.imageStorageId)
              : null;
            return {
              _id: product._id,
              name: product.name,
              price: product.price,
              description: product.description,
              imageUrl,
              stockEnabled: product.stockEnabled,
              currentStock: product.currentStock,
              hasOptions: optionGroup !== null,
              promotion: applied
                ? {
                    ...applied.promotion,
                    discountedPrice: applied.discountedPrice,
                  }
                : null,
            };
          }),
        );

        return {
          _id: category._id,
          name: category.name,
          products: enriched,
        };
      }),
    );

    return {
      categories: categoriesWithProducts.filter((c) => c.products.length > 0),
    };
  },
});

export const createGuestPendingMercadoPagoOrder = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    items: orderItemsValidator,
    pickupName: v.string(),
    customerPhone: v.optional(v.string()),
    guestPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    mpPreferenceId: v.string(),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor || !vendor.active) {
      throw new Error("Vendor not found or inactive");
    }

    // Validate availability/stock and recompute prices server-side (promotions)
    const { validatedItems, totalAmount } = await validateAndPriceItems(
      ctx,
      args.vendorId,
      args.items,
      args.branchId,
    );

    const stage = await resolveInitialStage(ctx, args.vendorId, args.branchId);

    // Create order WITHOUT order number (assigned when payment is confirmed)
    const orderId = await ctx.db.insert("orders", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      customerId: undefined,
      customerName: args.pickupName,
      customerPhone: args.customerPhone,
      guestPhone: args.guestPhone,
      status: "created",
      stageId: stage?.stageId,
      paymentStatus: "pending",
      paymentMethod: "mercadopago",
      paymentId: undefined,
      totalAmount,
      items: validatedItems,
      note: args.note,
      pickupName: args.pickupName,
      orderNumber: 0, // placeholder — assigned by webhook on payment
      mpPreferenceId: args.mpPreferenceId,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });

    // Create initial order event (no actorId — guest)
    await ctx.db.insert("orderEvents", {
      orderId,
      fromStatus: undefined,
      toStatus: "created",
      stageId: stage?.stageId,
      stageName: stage?.stageName,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats — track order creation
    await ctx.runMutation(internal.dailyStats.incrementCreation, {
      vendorId: args.vendorId,
      branchId: args.branchId,
      orderCreationTime: Date.now(),
    });

    // Enqueue notification for vendor owner
    await ctx.runMutation(internal.notifications.enqueue, {
      userId: vendor.ownerId,
      orderId,
      type: "in_app",
      title: "Nuevo pedido",
      body: `Pedido pendiente de pago de ${args.pickupName}`,
    });

    return orderId;
  },
});

export const createPendingMercadoPagoOrder = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    items: orderItemsValidator,
    pickupName: v.string(),
    customerId: v.id("users"),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    mpPreferenceId: v.string(),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor || !vendor.active) {
      throw new Error("Vendor not found or inactive");
    }

    // Validate availability/stock and recompute prices server-side (promotions)
    const { validatedItems, totalAmount } = await validateAndPriceItems(
      ctx,
      args.vendorId,
      args.items,
      args.branchId,
    );

    const stage = await resolveInitialStage(ctx, args.vendorId, args.branchId);

    // Create order WITHOUT order number (assigned when payment is confirmed)
    const orderId = await ctx.db.insert("orders", {
      vendorId: args.vendorId,
      branchId: args.branchId,
      customerId: args.customerId,
      customerName: args.customerName,
      customerPhone: args.customerPhone,
      status: "created",
      stageId: stage?.stageId,
      paymentStatus: "pending",
      paymentMethod: "mercadopago",
      paymentId: undefined,
      totalAmount,
      items: validatedItems,
      note: args.note,
      pickupName: args.pickupName,
      orderNumber: 0, // placeholder — assigned by webhook on payment
      mpPreferenceId: args.mpPreferenceId,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });

    // Create initial order event
    await ctx.db.insert("orderEvents", {
      orderId,
      fromStatus: undefined,
      toStatus: "created",
      stageId: stage?.stageId,
      stageName: stage?.stageName,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats — track order creation
    await ctx.runMutation(internal.dailyStats.incrementCreation, {
      vendorId: args.vendorId,
      branchId: args.branchId,
      orderCreationTime: Date.now(),
    });

    // Enqueue notification for vendor owner
    await ctx.runMutation(internal.notifications.enqueue, {
      userId: vendor.ownerId,
      orderId,
      type: "in_app",
      title: "Nuevo pedido",
      body: `Pedido pendiente de pago de ${args.pickupName}`,
    });

    return orderId;
  },
});

/**
 * Verifica que el rol del staff pueda avanzar una etapa cuyo responsable es
 * `stageRole`. Owner/admin/manager y platform admin pueden avanzar cualquier
 * etapa; los roles operativos (cocina/garzón/caja) solo las suyas o "any".
 */
function assertStageRole(
  staff: Doc<"staff"> | null,
  stageRole: Doc<"orderStages">["role"],
  user: Doc<"users">,
): void {
  if (user.isPlatformAdmin) return;
  if (staff === null) return;
  const elevated = ["owner", "admin", "manager"];
  if (elevated.includes(staff.role)) return;
  if (stageRole === "any" || stageRole === "system") return;
  if (staff.role === stageRole) return;
  throw new Error(
    `Tu rol no puede avanzar esta etapa (responsable: ${stageRole})`,
  );
}

export const transition = mutation({
  args: {
    orderId: v.id("orders"),
    toStageId: v.id("orderStages"),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (order === null) {
      throw new Error("Order not found");
    }

    // Authorize: orders.manage on the branch (or vendor if legacy no-branch).
    const branch = await resolveBranchForVendor(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const auth =
      branch !== null
        ? await requireBranchAccess(ctx, branch._id, "orders.manage")
        : await requirePermission(ctx, order.vendorId, "orders.manage");
    const { user, staff } = auth;

    const targetStage = await ctx.db.get(args.toStageId);
    if (targetStage === null || targetStage.vendorId !== order.vendorId) {
      throw new Error("Etapa no válida");
    }
    if (!targetStage.active) {
      throw new Error("Etapa inactiva");
    }
    if (targetStage.systemBucket === "cancelled") {
      throw new Error("Usá cancelar para cancelar el pedido");
    }

    const stages = await loadStages(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const currentStage = order.stageId ? await ctx.db.get(order.stageId) : null;
    if (currentStage !== null) {
      const allowed = allowedNextStages(stages, currentStage);
      if (!allowed.some((s) => s._id === targetStage._id)) {
        throw new Error(
          `No se puede avanzar a "${targetStage.name}" desde "${currentStage.name}"`,
        );
      }
    }

    assertStageRole(staff, targetStage.role, user);

    const prevStatus = order.status;
    const newStatus = targetStage.systemBucket;

    await ctx.db.patch(args.orderId, {
      stageId: targetStage._id,
      status: newStatus,
    });

    // Consumo de inventario al entrar a una etapa consumidora.
    if (targetStage.consumesInventory) {
      await applyInventoryConsumption(ctx, order, user._id);
    }

    // marksPaid: entrar a un bucket "paid" confirma el pago.
    if (newStatus === "paid" && order.paymentStatus !== "completed") {
      await ctx.db.patch(args.orderId, { paymentStatus: "completed" });
    }

    // Tiempo de preparación al llegar por primera vez a "ready" (A2.1).
    let prepTimeMs: number | undefined;
    if (newStatus === "ready" && prevStatus !== "ready") {
      const events = await ctx.db
        .query("orderEvents")
        .withIndex("byOrder", (q) => q.eq("orderId", args.orderId))
        .collect();
      const inPrepEvent = events.find((e) => e.toStatus === "in_preparation");
      if (inPrepEvent) {
        prepTimeMs = Date.now() - inPrepEvent.timestamp;
        await ctx.db.patch(args.orderId, { prepTimeMs });
      }
    }

    const firstTimeClosed =
      newStatus === "picked_up" && prevStatus !== "picked_up";

    // Fidelización: acumular puntos al cerrar el pedido por primera vez.
    if (firstTimeClosed) {
      await ctx.runMutation(internal.loyalty.accrueForOrder, {
        orderId: args.orderId,
      });
    }

    // Create order event
    await ctx.db.insert("orderEvents", {
      orderId: args.orderId,
      fromStatus: prevStatus,
      toStatus: newStatus,
      stageId: targetStage._id,
      stageName: targetStage.name,
      actorId: user._id,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats (B2.2). El bucket "created" no se agrega acá
    // (solo se registra al crear la orden vía incrementCreation).
    if (newStatus !== "created") {
      await ctx.runMutation(internal.dailyStats.upsertDailyStats, {
        vendorId: order.vendorId,
        branchId: order.branchId,
        orderCreationTime: order._creationTime,
        prevStatus,
        newStatus,
        totalAmount: firstTimeClosed ? order.totalAmount : undefined,
        prepTimeMs: firstTimeClosed ? order.prepTimeMs ?? prepTimeMs : undefined,
        items: firstTimeClosed
          ? order.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              subtotal: item.subtotal,
            }))
          : undefined,
      });
    }

    // Notify customer of status change (skip if guest order — no user to notify)
    if (order.customerId) {
      await ctx.runMutation(internal.notifications.enqueue, {
        userId: order.customerId,
        orderId: args.orderId,
        type: "browser",
        title: "Actualización del pedido",
        body: `Pedido #${order.orderNumber}: ${targetStage.name}`,
      });
    }
  },
});

export const cancel = mutation({
  args: {
    orderId: v.id("orders"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (order === null) {
      throw new Error("Order not found");
    }

    // Cancelación disponible desde cualquier etapa no terminal, con permiso.
    // El cliente puede cancelar su propio pedido temprano; el staff con permiso
    // puede cancelar con autorización (casos especiales tras enviar a cocina).
    const auth = await getAuthUser(ctx);
    if (auth === null) throw new Error("Not authenticated");
    const { user } = auth;
    const isOwnerCustomer =
      order.customerId !== undefined && order.customerId === user._id;
    if (!isOwnerCustomer) {
      const branch = await resolveBranchForVendor(
        ctx,
        order.vendorId,
        order.branchId ?? undefined,
      );
      if (branch !== null) {
        await requireBranchAccess(ctx, branch._id, "orders.manage");
      } else {
        await requirePermission(ctx, order.vendorId, "orders.manage");
      }
    }

    if (order.status === "picked_up" || order.status === "cancelled") {
      throw new Error(`No se puede cancelar un pedido en "${order.status}"`);
    }

    const stages = await loadStages(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const cancelStage = cancellationStage(stages);

    await ctx.db.patch(args.orderId, {
      status: "cancelled",
      stageId: cancelStage?._id ?? order.stageId,
    });

    await ctx.db.insert("orderEvents", {
      orderId: args.orderId,
      fromStatus: order.status,
      toStatus: "cancelled",
      stageId: cancelStage?._id,
      stageName: cancelStage?.name ?? "Cancelado",
      actorId: user._id,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats (B2.3)
    await ctx.runMutation(internal.dailyStats.upsertDailyStats, {
      vendorId: order.vendorId,
      branchId: order.branchId,
      orderCreationTime: order._creationTime,
      prevStatus: order.status,
      newStatus: "cancelled",
    });

    // Notify the other party
    const isCustomer = order.customerId ? user._id === order.customerId : false;
    const vendor = await ctx.db.get(order.vendorId);

    // Notify either vendor (if customer cancelled) or customer (if vendor cancelled)
    // For guest orders without customerId, only notify the vendor
    const notifyUserId = isCustomer ? vendor!.ownerId : (order.customerId ?? vendor!.ownerId);
    await ctx.runMutation(internal.notifications.enqueue, {
      userId: notifyUserId,
      orderId: args.orderId,
      type: "in_app",
      title: "Pedido cancelado",
      body: args.reason ?? `Pedido #${order.orderNumber} cancelado`,
    });
  },
});

export const markAsPaid = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (order === null) {
      throw new Error("Order not found");
    }

    // Authorize with orders.manage (payment confirmation is a staff action).
    const branch = await resolveBranchForVendor(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const auth =
      branch !== null
        ? await requireBranchAccess(ctx, branch._id, "orders.manage")
        : await requirePermission(ctx, order.vendorId, "orders.manage");
    const { user } = auth;

    // Only created orders can be marked as paid (cash payment by provider)
    if (order.status !== "created") {
      throw new Error("Only created orders can be marked as paid");
    }

    const stages = await loadStages(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const paidStage = stageForBucket(stages, "paid");

    // Transition to paid status and update paymentStatus
    await ctx.db.patch(args.orderId, {
      status: "paid",
      stageId: paidStage?._id ?? order.stageId,
      paymentStatus: "completed",
    });

    await ctx.db.insert("orderEvents", {
      orderId: args.orderId,
      fromStatus: "created",
      toStatus: "paid",
      stageId: paidStage?._id,
      stageName: paidStage?.name ?? "Pagado",
      actorId: user._id,
      timestamp: Date.now(),
    });

    // Shadow-write dailyStats (B2.4)
    await ctx.runMutation(internal.dailyStats.upsertDailyStats, {
      vendorId: order.vendorId,
      branchId: order.branchId,
      orderCreationTime: order._creationTime,
      prevStatus: "created",
      newStatus: "paid",
    });

    // Notify customer (skip if guest order — no user to notify)
    if (order.customerId) {
      await ctx.runMutation(internal.notifications.enqueue, {
        userId: order.customerId,
        orderId: args.orderId,
        type: "browser",
        title: "Pago confirmado",
        body: `Pago confirmado para pedido #${order.orderNumber}`,
      });
    }
  },
});

export const get = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.orderId);
  },
});

export const listByVendorAndStatus = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    status: v.union(
      v.literal("created"),
      v.literal("paid"),
      v.literal("in_preparation"),
      v.literal("ready"),
      v.literal("picked_up"),
      v.literal("cancelled"),
    ),
  },
  handler: async (ctx, args) => {
    if (args.branchId !== undefined) {
      return await ctx.db
        .query("orders")
        .withIndex("byBranchAndStatus", (q) =>
          q.eq("branchId", args.branchId).eq("status", args.status),
        )
        .order("desc")
        .collect();
    }
    return await ctx.db
      .query("orders")
      .withIndex("byVendorAndStatus", (q) =>
        q.eq("vendorId", args.vendorId).eq("status", args.status),
      )
      .order("desc")
      .collect();
  },
});

export const listByCustomer = query({
  args: {},
  handler: async (ctx) => {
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

    return await ctx.db
      .query("orders")
      .withIndex("byCustomer", (q) => q.eq("customerId", user._id))
      .order("desc")
      .collect();
  },
});

export const listByTableSession = query({
  args: { tableSessionId: v.id("tableSessions") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("orders")
      .withIndex("byTableSession", (q) =>
        q.eq("tableSessionId", args.tableSessionId),
      )
      .order("desc")
      .collect();
  },
});

/**
 * Tablero dinámico de pedidos construido desde las etapas configuradas del
 * comercio (EtapaCicloOrden). Devuelve las columnas (etapas del flujo) con sus
 * pedidos actuales. Filtro opcional por garzón: solo las mesas asignadas.
 */
export const getBoard = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    // Si true, limita a las mesas asignadas al garzón autenticado.
    onlyMyTables: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const allStages = await loadStages(
      ctx,
      args.vendorId,
      args.branchId,
    );
    const stages = allStages
      .filter((s) => s.active && s.systemBucket !== "cancelled")
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Resolver mesas asignadas al garzón (si corresponde).
    let allowedSessionIds: Set<string> | null = null;
    if (args.onlyMyTables) {
      const auth = await getAuthUser(ctx);
      if (auth !== null) {
        const staff = await ctx.db
          .query("staff")
          .withIndex("byUserAndVendor", (q) =>
            q.eq("userId", auth.user._id).eq("vendorId", args.vendorId),
          )
          .unique();
        if (staff !== null) {
          const myTables = (
            await ctx.db
              .query("tables")
              .withIndex("byAssignedStaff", (q) =>
                q.eq("assignedStaffId", staff._id),
              )
              .collect()
          ).map((t) => t._id);
          allowedSessionIds = new Set();
          for (const tableId of myTables) {
            const sessions = await ctx.db
              .query("tableSessions")
              .withIndex("byTableAndStatus", (q) =>
                q.eq("tableId", tableId).eq("status", "active"),
              )
              .collect();
            sessions.forEach((s) => allowedSessionIds!.add(s._id));
          }
        }
      }
    }

    const columns = await Promise.all(
      stages.map(async (stage) => {
        const orders =
          args.branchId !== undefined
            ? await ctx.db
                .query("orders")
                .withIndex("byBranchAndStage", (q) =>
                  q.eq("branchId", args.branchId).eq("stageId", stage._id),
                )
                .order("desc")
                .collect()
            : await ctx.db
                .query("orders")
                .withIndex("byVendorAndStage", (q) =>
                  q.eq("vendorId", args.vendorId).eq("stageId", stage._id),
                )
                .order("desc")
                .collect();

        const filtered =
          allowedSessionIds === null
            ? orders
            : orders.filter(
                (o) =>
                  o.tableSessionId !== undefined &&
                  allowedSessionIds!.has(o.tableSessionId),
              );

        // Etapas a las que puede avanzar cada pedido en esta columna.
        const nextStages = allowedNextStages(allStages, stage).map((s) => ({
          _id: s._id,
          name: s.name,
          role: s.role,
          systemBucket: s.systemBucket,
        }));

        return {
          stage: {
            _id: stage._id,
            name: stage.name,
            role: stage.role,
            systemBucket: stage.systemBucket,
            targetMinutes: stage.targetMinutes,
            sortOrder: stage.sortOrder,
          },
          nextStages,
          orders: filtered,
        };
      }),
    );

    return { columns };
  },
});

/** Etapas a las que puede avanzar un pedido puntual (para detalle/tracking). */
export const allowedTransitionsForOrder = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (order === null) return { current: null, next: [] };
    const stages = await loadStages(
      ctx,
      order.vendorId,
      order.branchId ?? undefined,
    );
    const current = order.stageId
      ? stages.find((s) => s._id === order.stageId) ?? null
      : null;
    const next = current !== null ? allowedNextStages(stages, current) : [];
    return {
      current: current
        ? { _id: current._id, name: current.name, systemBucket: current.systemBucket }
        : null,
      next: next.map((s) => ({
        _id: s._id,
        name: s.name,
        role: s.role,
        systemBucket: s.systemBucket,
      })),
    };
  },
});

/** Historial de eventos (etapas) de un pedido, ordenado cronológicamente. */
export const listEvents = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const events = await ctx.db
      .query("orderEvents")
      .withIndex("byOrder", (q) => q.eq("orderId", args.orderId))
      .collect();
    return events.sort((a, b) => a.timestamp - b.timestamp);
  },
});

/**
 * One-off backfill: for an existing vendor's orders, seed the `options` array on
 * every stored item whose product has option groups, choosing a default for each
 * required single-select group (first available by sortOrder). Optional / multi
 * groups are left empty. Recomputes unitPrice/subtotal/totalAmount. Idempotent:
 * skips items that already have options. Pass `dryRun: true` to preview without
 * writing.
 */
export const seedOptionsForVendorOrders = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? false;
    const statuses = [
      "created",
      "paid",
      "in_preparation",
      "ready",
      "picked_up",
      "cancelled",
    ] as const;

    const report: {
      orderId: Id<"orders">;
      orderNumber: number;
      changedItems: number;
      newTotal: number;
    }[] = [];

    for (const status of statuses) {
      const orders = await ctx.db
        .query("orders")
        .withIndex("byVendorAndStatus", (q) =>
          q.eq("vendorId", args.vendorId).eq("status", status),
        )
        .collect();

      for (const order of orders) {
        let changed = 0;
        const items = [...order.items] as (typeof order.items)[number][];

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          // Skip items already denormalized with options.
          if (item.options && item.options.length > 0) {
            // Still keep options already set; do nothing.
            changed = changed;
            continue;
          }

          // Load groups for this product.
          const groups = await ctx.db
            .query("optionGroups")
            .withIndex("byProduct", (q) => q.eq("productId", item.productId))
            .collect();
          groups.sort((a, b) => a.sortOrder - b.sortOrder);

          // Only seed groups that are single + required.
          const requiredSingle = groups.filter(
            (g) => g.selectionType === "single" && g.required,
          );

          if (requiredSingle.length === 0) {
            changed = changed; // Nothing required → leave blank.
            continue;
          }

          const selectedOptionIds: Id<"options">[] = [];
          for (const group of requiredSingle) {
            const opts = await ctx.db
              .query("options")
              .withIndex("byGroup", (q) => q.eq("groupId", group._id))
              .collect();
            opts.sort((a, b) => a.sortOrder - b.sortOrder);
            const firstAvailable = opts.find((o) => o.available);
            if (firstAvailable === undefined) continue;
            selectedOptionIds.push(firstAvailable._id);
          }

          if (selectedOptionIds.length === 0) {
            changed = changed; // No available options → skip.
            continue;
          }

          // Resolve to denormalized options + price delta.
          const { options, deltaTotal } = await resolveItemOptions(
            ctx,
            item.productId,
            item.productName,
            selectedOptionIds,
          );

          if (options.length === 0) {
            changed = changed; // Resolver returned none → skip.
            continue;
          }

          // Preserve historical base price; just add the option delta.
          // All chosen defaults here have priceDelta 0, so totals are unchanged.
          const baseUnitPrice = item.unitPrice;
          const newUnitPrice = baseUnitPrice + deltaTotal;
          items[i] = {
            ...item,
            unitPrice: newUnitPrice,
            subtotal: newUnitPrice * item.quantity,
            options,
          };
          changed++;
        }

        if (!dryRun) {
          const newTotalAmount = items.reduce((s, it) => s + it.subtotal, 0);
          await ctx.db.patch(order._id, {
            items,
            totalAmount: newTotalAmount,
          });
        }

        if (changed > 0) {
          report.push({
            orderId: order._id,
            orderNumber: order.orderNumber,
            changedItems: changed,
            newTotal: items.reduce((s, it) => s + it.subtotal, 0),
          });
        }
      }
    }

    return report;
  },
});
