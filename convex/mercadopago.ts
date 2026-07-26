import {
  mutation,
  internalQuery,
  internalMutation,
  internalAction,
  httpAction,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { buildPromotionResolver } from "./promotions";
import { loadStages, stageForBucket } from "./orderStages";

/**
 * Resuelve la etapa (EtapaCicloOrden) con bucket "paid" para una orden, usada
 * por el webhook de Mercado Pago para mover la orden a la etapa de pago
 * configurada por el comercio.
 */
async function resolvePaidStage(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  branchId: Id<"branches"> | undefined,
): Promise<{ _id: Id<"orderStages">; name: string } | null> {
  const stages = await loadStages(ctx, vendorId, branchId);
  const stage = stageForBucket(stages, "paid");
  return stage ? { _id: stage._id, name: stage.name } : null;
}

// ============================================================================
// Helpers
// ============================================================================

type MpItem = {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  currency_id?: string;
};

/**
 * Recompute the `unit_price` of every Mercado Pago preference item on the
 * server from the product record + active promotions. The client-supplied
 * price is ignored so the amount charged at checkout cannot be tampered with
 * and always matches the discount shown in the menu. `item.id` is the
 * product id (as set by the checkout frontend).
 */
async function recomputeMpItemPrices(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  items: MpItem[],
): Promise<MpItem[]> {
  const resolver = await buildPromotionResolver(ctx, vendorId, Date.now());
  return await Promise.all(
    items.map(async (item) => {
      const product = await ctx.db.get(item.id as Id<"products">);
      if (product === null) {
        throw new Error(`Product ${item.id} not found`);
      }
      const applied = resolver.forProduct(product);
      const unit_price = applied ? applied.discountedPrice : product.price;
      return { ...item, unit_price };
    }),
  );
}

/**
 * Generate a cryptographically random CSRF state string for OAuth.
 * Uses the Web Crypto API (available in both V8 and Node Convex runtimes).
 */
function generateCSRFState(): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let state = "";
  for (let i = 0; i < 32; i++) {
    state += chars[bytes[i] % chars.length];
  }
  return state;
}

/** Fetch a required environment variable, throwing if not set. */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Environment variable ${name} is not set`);
  }
  return value;
}

// ============================================================================
// 2.1 OAuth Flow
// ============================================================================

/**
 * Client-facing mutation that generates the Mercado Pago OAuth authorization URL.
 * Creates a CSRF state entry in `oauthStates` so the callback can validate it.
 *
 * Note: This is a `mutation` rather than `query` because it inserts a row
 * into `oauthStates`. Convex queries are read-only at runtime.
 */
export const generateAuthUrl = mutation({
  args: {
    vendorId: v.id("vendors"),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor) throw new Error("Vendor not found");

    // Generate CSRF state and store it with 10-minute TTL
    const state = generateCSRFState();
    const expiresAt = Date.now() + 10 * 60 * 1000;

    await ctx.db.insert("oauthStates", {
      vendorId: args.vendorId,
      state,
      expiresAt,
    });

    const clientId = requireEnv("MP_CLIENT_ID");
    const redirectUri = requireEnv("MP_REDIRECT_URI");

    const authUrl =
      `https://auth.mercadopago.com/authorization` +
      `?client_id=${encodeURIComponent(clientId)}` +
      `&response_type=code` +
      `&platform_id=mp` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${encodeURIComponent(state)}`;

    return { url: authUrl };
  },
});

/**
 * Validates an OAuth state nonce against `oauthStates`.
 * Called via `ctx.runQuery` from the OAuth callback httpAction.
 */
export const validateOAuthState = internalQuery({
  args: { state: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("oauthStates")
      .withIndex("byState", (q) => q.eq("state", args.state))
      .first();

    if (!existing) throw new Error("Invalid OAuth state");
    if (existing.expiresAt < Date.now()) {
      throw new Error("OAuth state expired");
    }
    return existing;
  },
});

/**
 * Stores OAuth tokens and updates the vendor config atomically.
 * Called via `ctx.runMutation` from the OAuth callback httpAction.
 */
export const storeOAuthTokens = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    accessToken: v.string(),
    refreshToken: v.string(),
    publicKey: v.string(),
    mpUserId: v.number(),
    expiresAt: v.number(),
    scope: v.string(),
    liveMode: v.boolean(),
    state: v.string(),
  },
  handler: async (ctx, args) => {
    // Delete any existing tokens for this vendor (re-connection)
    const existingTokens = await ctx.db
      .query("mercadopagoTokens")
      .withIndex("byVendorId", (q) => q.eq("vendorId", args.vendorId))
      .first();

    if (existingTokens) {
      await ctx.db.delete(existingTokens._id);
    }

    // Insert new tokens
    await ctx.db.insert("mercadopagoTokens", {
      vendorId: args.vendorId,
      accessToken: args.accessToken,
      refreshToken: args.refreshToken,
      publicKey: args.publicKey,
      mpUserId: args.mpUserId,
      expiresAt: args.expiresAt,
      scope: args.scope,
      liveMode: args.liveMode,
    });

    // Update vendor config atomically
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor) throw new Error("Vendor not found");

    await ctx.db.patch(args.vendorId, {
      config: {
        ...vendor.config,
        paymentMode: vendor.config.paymentMode ?? "pay_after",
        mercadoPago: {
          connected: true,
          publicKey: args.publicKey,
          mpUserId: args.mpUserId,
          connectedAt: Date.now(),
          refreshStatus: "healthy",
        },
      },
    });

    // Delete the used OAuth state (one-time use)
    const oauthState = await ctx.db
      .query("oauthStates")
      .withIndex("byState", (q) => q.eq("state", args.state))
      .first();

    if (oauthState) {
      await ctx.db.delete(oauthState._id);
    }
  },
});

/**
 * OAuth callback httpAction.
 * GET /mp-oauth-callback?code=...&state=...
 *
 * 1. Validates the CSRF state
 * 2. Exchanges the authorization code for tokens via MP API
 * 3. Stores tokens and updates vendor config
 * 4. Redirects the browser to the settings page
 */
export const handleOAuthCallback = httpAction(async (ctx, request) => {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  // Build the frontend settings URL for redirects
  const settingsUrl = `${url.origin}/dashboard/settings`;

  // MP returned an error (user denied authorization, etc.)
  if (error) {
    return Response.redirect(
      `${settingsUrl}?mp_error=${encodeURIComponent(error)}`,
      302,
    );
  }

  if (!code || !state) {
    return Response.redirect(`${settingsUrl}?mp_error=missing_params`, 302);
  }

  // 1. Validate the CSRF state
  let vendorId: Id<"vendors">;
  try {
    const stateDoc = await ctx.runQuery(internal.mercadopago.validateOAuthState, {
      state,
    });
    vendorId = stateDoc.vendorId as Id<"vendors">;
  } catch (err) {
    console.error("OAuth state validation failed:", err);
    return new Response("Invalid or expired state", { status: 400 });
  }

  // 2. Exchange the authorization code for tokens
  try {
    const clientId = requireEnv("MP_CLIENT_ID");
    const clientSecret = requireEnv("MP_CLIENT_SECRET");
    const redirectUri = requireEnv("MP_REDIRECT_URI");

    const tokenResponse = await fetch(
      "https://api.mercadopago.com/oauth/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      },
    );

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error("OAuth token exchange failed:", errorText);
      return Response.redirect(
        `${settingsUrl}?mp_error=token_exchange_failed`,
        302,
      );
    }

    const data = await tokenResponse.json();

    // 3. Store tokens and update vendor config
    await ctx.runMutation(internal.mercadopago.storeOAuthTokens, {
      vendorId,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      publicKey: data.public_key ?? "",
      mpUserId: data.user_id,
      expiresAt: Date.now() + (data.expires_in ?? 21600) * 1000,
      scope: data.scope ?? "",
      liveMode: data.live_mode ?? false,
      state,
    });

    // 4. Redirect to settings with success flag
    return Response.redirect(`${settingsUrl}?mp_connected=true`, 302);
  } catch (err) {
    console.error("OAuth callback unexpected error:", err);
    return Response.redirect(`${settingsUrl}?mp_error=internal`, 302);
  }
});

// ============================================================================
// 2.2 Disconnect
// ============================================================================

/**
 * Disconnects a vendor from Mercado Pago.
 * Deletes the stored tokens and sets `mercadoPago.connected = false`.
 * Existing orders with pending MP payments are unaffected.
 */
export const disconnectMercadoPago = internalMutation({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    // Delete tokens
    const tokens = await ctx.db
      .query("mercadopagoTokens")
      .withIndex("byVendorId", (q) => q.eq("vendorId", args.vendorId))
      .first();

    if (tokens) {
      await ctx.db.delete(tokens._id);
    }

    // Update vendor config — preserve other config fields
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor) throw new Error("Vendor not found");

    await ctx.db.patch(args.vendorId, {
      config: {
        ...vendor.config,
        mercadoPago: {
          connected: false,
        },
      },
    });
  },
});

// ============================================================================
// 2.3 Create Preference
// ============================================================================

/**
 * Returns the Mercado Pago tokens for a given vendor.
 * Internal only — never exposed to clients.
 */
export const getTokensByVendorId = internalQuery({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("mercadopagoTokens")
      .withIndex("byVendorId", (q) => q.eq("vendorId", args.vendorId))
      .first();
  },
});

/**
 * Creates a Checkout Pro preference in Mercado Pago.
 * Returns `{ id, init_point }` — the client redirects to `init_point`.
 *
 * preCondition: vendor must have valid MP tokens (connected).
 */
export const createPreference = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    items: v.array(
      v.object({
        id: v.string(),
        title: v.string(),
        quantity: v.number(),
        unit_price: v.number(),
        currency_id: v.optional(v.string()),
      }),
    ),
    externalReference: v.string(),
    backUrls: v.object({
      success: v.string(),
      failure: v.string(),
      pending: v.string(),
    }),
    notificationUrl: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ id: string; init_point: string }> => {
    // Get vendor's access token
    const tokens: Doc<"mercadopagoTokens"> | null =
      await ctx.runQuery(internal.mercadopago.getTokensByVendorId, {
        vendorId: args.vendorId,
      });

    if (!tokens) {
      throw new Error("Mercado Pago not connected for this vendor");
    }

    // Format items with default currency (CLP) if not specified
    const items = args.items.map((item) => ({
      ...item,
      currency_id: item.currency_id ?? "CLP",
    }));

    const body = {
      items,
      external_reference: args.externalReference,
      back_urls: {
        success: args.backUrls.success,
        failure: args.backUrls.failure,
        pending: args.backUrls.pending,
      },
      auto_return: "approved",
      notification_url: args.notificationUrl,
    };

    const response: Response = await fetch(
      "https://api.mercadopago.com/checkout/preferences",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokens.accessToken}`,
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to create preference: ${response.status} ${errorText}`,
      );
    }

    const data: { id: string; init_point: string } = await response.json();
    return { id: data.id, init_point: data.init_point };
  },
});

// ============================================================================
// 2.4 Webhook Processing
// ============================================================================

/**
 * Verifies the Mercado Pago webhook HMAC-SHA256 signature.
 *
 * MP signature format: `ts={timestamp},v1={hexHash}`
 * Manifest format:    `id:{data.id};request-id:{x-request-id};ts:{ts};`
 */
async function verifyWebhookSignature(
  dataId: string,
  xSignature: string,
  xRequestId: string,
  secret: string,
): Promise<boolean> {
  // Parse signature header: "ts={timestamp},v1={hash}"
  const parts: Record<string, string> = {};
  for (const part of xSignature.split(",")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    parts[part.slice(0, eqIndex).trim()] = part.slice(eqIndex + 1).trim();
  }

  const ts = parts["ts"];
  const v1 = parts["v1"];

  if (!ts || !v1) return false;

  // Build manifest
  const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;

  // Compute HMAC-SHA256 using Web Crypto API
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const manifestData = encoder.encode(manifest);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign("HMAC", cryptoKey, manifestData);

  // Convert to lowercase hex
  const computedHash = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return computedHash === v1.toLowerCase();
}

/**
 * Returns ALL Mercado Pago tokens.
 * Internal only — used by webhook to find the matching vendor for a payment.
 * Limited by Convex's 1MB response; acceptable for MVP vendor count.
 */
export const getAllTokens = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("mercadopagoTokens").collect();
  },
});

/**
 * Processes a payment notification from Mercado Pago.
 * Handles idempotency, stores payment record, and updates the linked order.
 *
 * Called via `ctx.runMutation` from the async payment processing action.
 */
export const processPaymentUpdate = internalMutation({
  args: {
    mpPaymentId: v.string(),
    vendorId: v.id("vendors"),
    status: v.string(),
    amount: v.number(),
    mpPreferenceId: v.optional(v.string()),
    rawData: v.optional(v.string()),
    orderId: v.optional(v.id("orders")),
  },
  handler: async (ctx, args) => {
    // Idempotency check — skip if already processed
    const existing = await ctx.db
      .query("mercadopagoPayments")
      .withIndex("byMpPaymentId", (q) =>
        q.eq("mpPaymentId", args.mpPaymentId),
      )
      .first();

    if (existing) {
      // Update raw data if it changed (webhook replay with more info)
      if (args.rawData && existing.rawData !== args.rawData) {
        await ctx.db.patch(existing._id, { rawData: args.rawData });
      }
      return;
    }

    // Store the payment record
    await ctx.db.insert("mercadopagoPayments", {
      vendorId: args.vendorId,
      orderId: args.orderId,
      mpPaymentId: args.mpPaymentId,
      mpPreferenceId: args.mpPreferenceId,
      status: args.status,
      amount: args.amount,
      rawData: args.rawData,
    });

    // Look up vendor config to determine payment mode
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor) return;

    const paymentMode = vendor.config.paymentMode ?? "pay_after";

    // Only process order updates for terminal payment states
    if (args.status === "approved") {
      if (paymentMode === "pay_first") {
        // pay_first: find the pending order by mpPreferenceId and complete it
        if (args.mpPreferenceId) {
          // No index on mpPreferenceId — collect pending orders and filter in JS
          const pendingOrders = await ctx.db
            .query("orders")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", args.vendorId).eq("status", "created"),
            )
            .collect();

          const matchedOrder = pendingOrders.find(
            (o) => o.mpPreferenceId === args.mpPreferenceId,
          );

          if (matchedOrder) {
            // Assign order number and transition to paid
            const orderNumber = (vendor.lastOrderNumber ?? 0) + 1;
            await ctx.db.patch(vendor._id, { lastOrderNumber: orderNumber });

            const paidStage = await resolvePaidStage(
              ctx,
              matchedOrder.vendorId,
              matchedOrder.branchId ?? undefined,
            );

            await ctx.db.patch(matchedOrder._id, {
              status: "paid",
              stageId: paidStage?._id ?? matchedOrder.stageId,
              paymentStatus: "completed",
              paymentMethod: "mercadopago",
              paymentId: args.mpPaymentId,
              orderNumber,
            });

            // Create order event
            await ctx.db.insert("orderEvents", {
              orderId: matchedOrder._id,
              fromStatus: "created",
              toStatus: "paid",
              stageId: paidStage?._id,
              stageName: paidStage?.name ?? "Pagado",
              timestamp: Date.now(),
            });

            // Also link the payment record to the order
            const paymentRecord = await ctx.db
              .query("mercadopagoPayments")
              .withIndex("byMpPaymentId", (q) =>
                q.eq("mpPaymentId", args.mpPaymentId),
              )
              .first();
            if (paymentRecord) {
              await ctx.db.patch(paymentRecord._id, {
                orderId: matchedOrder._id,
              });
            }

            // Shadow-write dailyStats (B2.5)
            await ctx.runMutation(
              internal.dailyStats.upsertDailyStats,
              {
                vendorId: matchedOrder.vendorId,
                branchId: matchedOrder.branchId,
                orderCreationTime: matchedOrder._creationTime,
                prevStatus: "created",
                newStatus: "paid",
              },
            );
          }
        }
      } else {
        // pay_after: find the order and transition to paid
        let order = args.orderId ? await ctx.db.get(args.orderId) : null;

        // If no orderId provided, try to find by mpPreferenceId
        if (!order && args.mpPreferenceId) {
          const vendorOrders = await ctx.db
            .query("orders")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", args.vendorId).eq("status", "created"),
            )
            .collect();

          order =
            vendorOrders.find((o) => o.mpPreferenceId === args.mpPreferenceId) ??
            null;
        }

        if (order && order.status === "created") {
          const paidStage = await resolvePaidStage(
            ctx,
            order.vendorId,
            order.branchId ?? undefined,
          );
          await ctx.db.patch(order._id, {
            status: "paid",
            stageId: paidStage?._id ?? order.stageId,
            paymentStatus: "completed",
            paymentMethod: "mercadopago",
            paymentId: args.mpPaymentId,
          });

          // Create order event
          await ctx.db.insert("orderEvents", {
            orderId: order._id,
            fromStatus: "created",
            toStatus: "paid",
            stageId: paidStage?._id,
            stageName: paidStage?.name ?? "Pagado",
            timestamp: Date.now(),
          });

          // Link payment record to order
          const paymentRecord = await ctx.db
            .query("mercadopagoPayments")
            .withIndex("byMpPaymentId", (q) =>
              q.eq("mpPaymentId", args.mpPaymentId),
            )
            .first();
          if (paymentRecord) {
            await ctx.db.patch(paymentRecord._id, { orderId: order._id });
          }

          // Shadow-write dailyStats (B2.5)
          await ctx.runMutation(
            internal.dailyStats.upsertDailyStats,
            {
              vendorId: order.vendorId,
              branchId: order.branchId,
              orderCreationTime: order._creationTime,
              prevStatus: "created",
              newStatus: "paid",
            },
          );
        }
      }
    } else if (
      args.status === "rejected" ||
      args.status === "cancelled" ||
      args.status === "refunded"
    ) {
      // Update the linked order's payment status
      let order = args.orderId ? await ctx.db.get(args.orderId) : null;

      if (!order && args.mpPreferenceId) {
        const vendorOrders = await ctx.db
          .query("orders")
          .withIndex("byVendorAndStatus", (q) =>
            q.eq("vendorId", args.vendorId).eq("status", "created"),
          )
          .collect();
        order =
          vendorOrders.find((o) => o.mpPreferenceId === args.mpPreferenceId) ??
          null;
      }

      if (
        order &&
        order.status !== "cancelled" &&
        order.status !== "picked_up"
      ) {
        const newPaymentStatus =
          args.status === "rejected" ? "failed" : "refunded";

        await ctx.db.patch(order._id, {
          paymentStatus: newPaymentStatus,
          paymentId: args.mpPaymentId,
        });

        // Link payment record
        const paymentRecord = await ctx.db
          .query("mercadopagoPayments")
          .withIndex("byMpPaymentId", (q) =>
            q.eq("mpPaymentId", args.mpPaymentId),
          )
          .first();
        if (paymentRecord) {
          await ctx.db.patch(paymentRecord._id, { orderId: order._id });
        }
      }
    }
  },
});

/**
 * Async handler that fetches payment details from the Mercado Pago API
 * and delegates to `processPaymentUpdate` for idempotent storage and
 * order state transitions.
 *
 * Scheduled by `processWebhook` via `ctx.scheduler.runAfter(0, ...)`.
 */
export const fetchAndProcessPayment = internalAction({
  args: {
    paymentId: v.string(),
    rawBody: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Try to resolve the payment by attempting each vendor's access token.
    // This is a brute-force approach acceptable for MVP; a production
    // system would use mpUserId or external_reference prefix to route.
    const tokensList = await ctx.runQuery(internal.mercadopago.getAllTokens, {});

    for (const tokenDoc of tokensList) {
      try {
        const response = await fetch(
          `https://api.mercadopago.com/v1/payments/${args.paymentId}`,
          {
            headers: {
              Authorization: `Bearer ${tokenDoc.accessToken}`,
            },
          },
        );

        if (response.ok) {
          const payment = await response.json();

          // Attempt to resolve the order from external_reference.
          // Format (set by createPreference caller):
          //   "vendorId:orderId"   for pay_after
          //   "vendorId:pending"   for pay_first (order created pending before redirect)
          let orderId = undefined;
          if (payment.external_reference) {
            const parts = payment.external_reference.split(":");
            if (parts.length === 2) {
              // Validate the prefix matches the vendor
              // The second part is the order ID or "pending"
              if (parts[1] !== "pending" && parts[1].length > 0) {
                orderId = parts[1] as any;
              }
            }
          }

          await ctx.runMutation(
            internal.mercadopago.processPaymentUpdate,
            {
              mpPaymentId: String(args.paymentId),
              vendorId: tokenDoc.vendorId,
              status: payment.status ?? "unknown",
              amount:
                payment.transaction_amount ??
                payment.transaction_details?.total_paid_amount ??
                0,
              mpPreferenceId: payment.preference_id ?? undefined,
              rawData: JSON.stringify(payment),
              orderId,
            },
          );

          return; // Payment processed successfully
        }
      } catch (err) {
        // Try the next vendor's token
        continue;
      }
    }

    console.warn(
      `Could not resolve payment ${args.paymentId} with any vendor token`,
    );
  },
});

/**
 * Webhook endpoint httpAction.
 * POST /mp-webhook
 *
 * 1. Validates the HMAC-SHA256 signature from MP
 * 2. Returns 200 immediately (MP expects <10s response)
 * 3. Schedules async payment processing via ctx.scheduler
 */
export const processWebhook = httpAction(async (ctx, request) => {
  const webhookSecret = process.env.MP_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("MP_WEBHOOK_SECRET is not set");
    return new Response("Webhook secret not configured", { status: 500 });
  }

  // 1. Extract headers
  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id");

  if (!xSignature || !xRequestId) {
    return new Response("Missing required headers (x-signature, x-request-id)", {
      status: 400,
    });
  }

  // 2. Parse body to extract data.id
  let body: any;
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }

  const dataId = body?.data?.id;
  if (!dataId) {
    return new Response("Missing data.id in webhook body", { status: 400 });
  }

  // 3. Validate HMAC-SHA256 signature
  const isValid = await verifyWebhookSignature(
    String(dataId),
    xSignature,
    xRequestId,
    webhookSecret,
  );

  if (!isValid) {
    return new Response("Invalid signature", { status: 401 });
  }

  // 4. Return 200 immediately and process asynchronously
  ctx.scheduler
    .runAfter(0, internal.mercadopago.fetchAndProcessPayment, {
      paymentId: String(dataId),
      rawBody: JSON.stringify(body),
    })
    .catch((err: unknown) => {
      console.error("Failed to schedule payment processing:", err);
    });

  return new Response("OK", { status: 200 });
});

// ============================================================================
// 2.5 Token Refresh (Cron Target)
// ============================================================================

/**
 * Returns all tokens whose `expiresAt` falls within `expiryWindowMs`
 * from the given `now` timestamp.
 */
export const getTokensExpiringSoon = internalQuery({
  args: { now: v.number(), expiryWindowMs: v.number() },
  handler: async (ctx, args) => {
    const expiryThreshold = args.now + args.expiryWindowMs;

    // Collect all tokens and filter by expiry in JS.
    // Acceptable for MVP vendor count; at scale, add an index on expiresAt.
    const allTokens = await ctx.db.query("mercadopagoTokens").collect();

    return allTokens.filter((t) => t.expiresAt <= expiryThreshold);
  },
});

/**
 * Atomically updates tokens after a successful refresh.
 * Also resets the `refreshStatus` to "healthy" on the vendor config.
 */
export const updateRefreshedTokens = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    accessToken: v.string(),
    refreshToken: v.string(),
    expiresAt: v.number(),
    scope: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("mercadopagoTokens")
      .withIndex("byVendorId", (q) => q.eq("vendorId", args.vendorId))
      .first();

    if (!existing) {
      console.warn(`No tokens found for vendor ${args.vendorId} during refresh`);
      return;
    }

    await ctx.db.patch(existing._id, {
      accessToken: args.accessToken,
      refreshToken: args.refreshToken,
      expiresAt: args.expiresAt,
      ...(args.scope !== undefined ? { scope: args.scope } : {}),
    });

    // Reset failure counter by marking refresh as healthy
    const vendor = await ctx.db.get(args.vendorId);
    if (vendor?.config.mercadoPago?.connected) {
      await ctx.db.patch(args.vendorId, {
        config: {
          ...vendor.config,
          mercadoPago: {
            ...vendor.config.mercadoPago!,
            refreshStatus: "healthy",
          },
        },
      });
    }
  },
});

/**
 * Records a token refresh failure for a vendor.
 * Sets `refreshStatus = "failed"` on the vendor config immediately.
 *
 * In a production system, you would track a consecutive failure counter
 * and only set "failed" after 3 consecutive failures. For MVP, we set
 * failed on the first failure so the vendor gets a clear signal to reconnect.
 */
export const recordRefreshFailure = internalMutation({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const vendor = await ctx.db.get(args.vendorId);
    if (!vendor?.config.mercadoPago?.connected) return;

    await ctx.db.patch(args.vendorId, {
      config: {
        ...vendor.config,
        mercadoPago: {
          ...vendor.config.mercadoPago!,
          refreshStatus: "failed",
        },
      },
    });
  },
});

/**
 * Token refresh cron job.
 *
 * Queries all tokens expiring within 120 minutes, refreshes each via
 * `POST /oauth/token` with `grant_type=refresh_token`, and atomically
 * updates the stored tokens.
 *
 * After consecutive failures, sets the vendor's `refreshStatus` to "failed"
 * so the frontend can show a "Reconectar" warning.
 */
export const refreshTokens = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const EXPIRY_WINDOW_MS = 120 * 60 * 1000; // 120 minutes

    const tokensList = await ctx.runQuery(
      internal.mercadopago.getTokensExpiringSoon,
      { now, expiryWindowMs: EXPIRY_WINDOW_MS },
    );

    if (tokensList.length === 0) return;

    const clientId = requireEnv("MP_CLIENT_ID");
    const clientSecret = requireEnv("MP_CLIENT_SECRET");

    for (const tokenDoc of tokensList) {
      try {
        const response = await fetch(
          "https://api.mercadopago.com/oauth/token",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              grant_type: "refresh_token",
              client_id: clientId,
              client_secret: clientSecret,
              refresh_token: tokenDoc.refreshToken,
            }),
          },
        );

        if (!response.ok) {
          const errorText = await response.text();
          console.error(
            `Token refresh failed for vendor ${tokenDoc.vendorId}: ${response.status} ${errorText}`,
          );
          await ctx.runMutation(internal.mercadopago.recordRefreshFailure, {
            vendorId: tokenDoc.vendorId,
          });
          continue;
        }

        const data = await response.json();

        // Atomically update access + refresh tokens
        await ctx.runMutation(internal.mercadopago.updateRefreshedTokens, {
          vendorId: tokenDoc.vendorId,
          accessToken: data.access_token,
          refreshToken: data.refresh_token ?? tokenDoc.refreshToken,
          expiresAt: now + (data.expires_in ?? 21600) * 1000,
          scope: data.scope ?? undefined,
        });
      } catch (err) {
        console.error(
          `Token refresh unexpected error for vendor ${tokenDoc.vendorId}:`,
          err,
        );
        await ctx.runMutation(internal.mercadopago.recordRefreshFailure, {
          vendorId: tokenDoc.vendorId,
        });
      }
    }
  },
});

// ============================================================================
// Public Wrappers (for frontend access)
// ============================================================================

/**
 * Public mutation that wraps the internal createPendingMercadoPagoOrder.
 * Creates a pending order (orderNumber=0) for the pay_first flow.
 * The frontend calls this BEFORE redirecting to MP.
 */
export const createPendingOrder = mutation({
  args: {
    vendorId: v.id("vendors"),
    items: v.array(
      v.object({
        productId: v.id("products"),
        productName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        subtotal: v.number(),
        notes: v.optional(v.string()),
        selectedOptionIds: v.optional(v.array(v.id("options"))),
      }),
    ),
    pickupName: v.string(),
    customerPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    mpPreferenceId: v.string(),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<Id<"orders">> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    const user = await ctx.db
      .query("users")
      .withIndex("byExternalId", (q) =>
        q.eq("externalId", identity.tokenIdentifier),
      )
      .unique();

    if (!user) throw new Error("User not found");

    return await ctx.runMutation(internal.orders.createPendingMercadoPagoOrder, {
      vendorId: args.vendorId,
      items: args.items,
      pickupName: args.pickupName,
      customerId: user._id,
      customerName: user.name,
      customerPhone: args.customerPhone,
      note: args.note,
      mpPreferenceId: args.mpPreferenceId,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });
  },
});

/**
 * Guest-facing mutation that wraps the internal createPreference action.
 * Does NOT require authentication.
 *
 * Returns `{ id, init_point }` — redirect the browser to `init_point`.
 */
export const createGuestPreference = mutation({
  args: {
    vendorId: v.id("vendors"),
    items: v.array(
      v.object({
        id: v.string(),
        title: v.string(),
        quantity: v.number(),
        unit_price: v.number(),
        currency_id: v.optional(v.string()),
      }),
    ),
    externalReference: v.string(),
  },
  handler: async (ctx, args): Promise<{ id: string; init_point: string }> => {
    // Verify vendor is connected to MP
    const tokens = await ctx.runQuery(
      internal.mercadopago.getTokensByVendorId,
      { vendorId: args.vendorId },
    );
    if (!tokens) throw new Error("Mercado Pago not connected for this vendor");

    const baseUrl = process.env.SITE_URL ?? "https://ventho.app";
    const backUrls = {
      success: `${baseUrl}/payment/callback`,
      failure: `${baseUrl}/payment/callback`,
      pending: `${baseUrl}/payment/callback`,
    };
    const notificationUrl = `${baseUrl}/mp-webhook`;

    // Recompute prices server-side (promotions) — never trust client unit_price.
    const items = await recomputeMpItemPrices(ctx, args.vendorId, args.items);

    return await ctx.runMutation(internal.mercadopago.createPreference, {
      vendorId: args.vendorId,
      items,
      externalReference: args.externalReference,
      backUrls,
      notificationUrl,
    });
  },
});

/**
 * Guest-facing mutation that wraps the internal createGuestPendingMercadoPagoOrder.
 * Creates a pending order (orderNumber=0) for the pay_first flow WITHOUT auth.
 * The frontend calls this BEFORE redirecting to MP.
 */
export const createGuestPendingOrder = mutation({
  args: {
    vendorId: v.id("vendors"),
    items: v.array(
      v.object({
        productId: v.id("products"),
        productName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        subtotal: v.number(),
        notes: v.optional(v.string()),
        selectedOptionIds: v.optional(v.array(v.id("options"))),
      }),
    ),
    pickupName: v.string(),
    customerPhone: v.optional(v.string()),
    note: v.optional(v.string()),
    mpPreferenceId: v.string(),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<Id<"orders">> => {
    return await ctx.runMutation(internal.orders.createGuestPendingMercadoPagoOrder, {
      vendorId: args.vendorId,
      items: args.items,
      pickupName: args.pickupName,
      customerPhone: args.customerPhone,
      note: args.note,
      mpPreferenceId: args.mpPreferenceId,
      tableSessionId: args.tableSessionId,
      isTableOrder: args.isTableOrder,
    });
  },
});

/**
 * Public mutation that wraps the internal createPreference action.
 *
 * The frontend must call an internalQuery first to get the vendor's MP tokens
 * and verify connection status, then call the internalAction to create the
 * preference. This wrapper handles both steps.
 *
 * Returns `{ id, init_point }` — redirect the browser to `init_point`.
 */
export const createPreferenceForCustomer = mutation({
  args: {
    vendorId: v.id("vendors"),
    items: v.array(
      v.object({
        id: v.string(),
        title: v.string(),
        quantity: v.number(),
        unit_price: v.number(),
        currency_id: v.optional(v.string()),
      }),
    ),
    externalReference: v.string(),
  },
  handler: async (ctx, args): Promise<{ id: string; init_point: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    // Verify vendor is connected to MP
    const tokens = await ctx.runQuery(
      internal.mercadopago.getTokensByVendorId,
      { vendorId: args.vendorId },
    );
    if (!tokens) throw new Error("Mercado Pago not connected for this vendor");

    const baseUrl = process.env.SITE_URL ?? "https://ventho.app";
    const backUrls = {
      success: `${baseUrl}/payment/callback`,
      failure: `${baseUrl}/payment/callback`,
      pending: `${baseUrl}/payment/callback`,
    };
    const notificationUrl = `${baseUrl}/mp-webhook`;

    // Recompute prices server-side (promotions) — never trust client unit_price.
    const items = await recomputeMpItemPrices(ctx, args.vendorId, args.items);

    return await ctx.runMutation(internal.mercadopago.createPreference, {
      vendorId: args.vendorId,
      items,
      externalReference: args.externalReference,
      backUrls,
      notificationUrl,
    });
  },
});
