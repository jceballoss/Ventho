import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { Webhook } from "svix";
import { internal } from "./_generated/api";
import { handleOAuthCallback, processWebhook } from "./mercadopago";

const http = httpRouter();

// Clerk webhook endpoint — verifies signature and creates/updates/deletes users
http.route({
  path: "/clerk-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const webhookSecret = process.env.CLERK_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error("CLERK_WEBHOOK_SECRET is not set");
      return new Response("Webhook secret not configured", { status: 500 });
    }

    // Verify the webhook signature
    const svix_id = request.headers.get("svix-id");
    const svix_timestamp = request.headers.get("svix-timestamp");
    const svix_signature = request.headers.get("svix-signature");

    if (!svix_id || !svix_timestamp || !svix_signature) {
      return new Response("Missing svix headers", { status: 400 });
    }

    const payload = await request.text();
    const wh = new Webhook(webhookSecret);

    let evt: any;
    try {
      evt = wh.verify(payload, {
        "svix-id": svix_id,
        "svix-timestamp": svix_timestamp,
        "svix-signature": svix_signature,
      });
    } catch (err) {
      console.error("Webhook verification failed:", err);
      return new Response("Invalid signature", { status: 401 });
    }

    const { type, data } = evt;
    console.log("Clerk webhook received:", type, "for user:", data.id);

    if (type === "user.created" || type === "user.updated") {
      const { id, email_addresses, image_url, first_name, last_name, username, public_metadata } = data;

      const email = email_addresses?.[0]?.email_address ?? "";
      const name = [first_name, last_name].filter(Boolean).join(" ") || username || "Unknown";

      // Read isPlatformAdmin from Clerk's public_metadata (snake_case)
      const isPlatformAdmin = public_metadata?.is_platform_admin ?? false;

      // Build tokenIdentifier to match Clerk's format
      // Clerk uses: https://<issuer-domain>|<user_id> (pipe separator, not slash)
      const issuerDomain = process.env.CLERK_JWT_ISSUER_DOMAIN!;
      const tokenIdentifier = `${issuerDomain}|${id}`;

      console.log("Upserting user:", { tokenIdentifier, email, name, isPlatformAdmin });

      const userId = await ctx.runMutation(internal.users.upsertFromClerk, {
        tokenIdentifier,
        email,
        name,
        imageUrl: image_url,
        isPlatformAdmin,
      });

      console.log("User upserted successfully:", id);

      // Apply any pending vendor invitations matching this email.
      if (type === "user.created" && email) {
        await ctx.runMutation(internal.invitations.applyPendingInvitations, {
          email,
          userId,
        });
      }
    }

    if (type === "user.deleted") {
      console.log("User deleted in Clerk:", data.id);

      // data.id can be undefined on user.deleted if the user was never synced.
      if (data.id) {
        const issuerDomain = process.env.CLERK_JWT_ISSUER_DOMAIN!;
        const tokenIdentifier = `${issuerDomain}|${data.id}`;

        await ctx.runMutation(internal.users.deleteFromClerk, {
          tokenIdentifier,
        });

        console.log("User deleted from Convex:", data.id);
      }
    }

    return new Response("OK", { status: 200 });
  }),
});

// Mercado Pago OAuth callback — GET /mp-oauth-callback
http.route({
  path: "/mp-oauth-callback",
  method: "GET",
  handler: handleOAuthCallback,
});

// Mercado Pago webhook — POST /mp-webhook
http.route({
  path: "/mp-webhook",
  method: "POST",
  handler: processWebhook,
});

export default http;