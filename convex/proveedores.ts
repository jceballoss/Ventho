import { query, mutation, action, internalMutation } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { requirePermission } from "./authHelpers";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const CLERK_API = "https://api.clerk.com/v1";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function baseSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40) || "proveedor";
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/**
 * List the proveedores (comercios "local") created by a productora, with the
 * access status of each (active owner vs pending invitation) and how many
 * events they're linked to.
 */
export const listByProductora = query({
  args: { productoraId: v.id("vendors") },
  handler: async (ctx, args) => {
    const { vendor } = await requirePermission(
      ctx,
      args.productoraId,
      "proveedores.manage",
    );
    if (vendor.vendorType !== "productora") {
      throw new Error("Solo las productoras pueden gestionar proveedores");
    }

    const proveedores = await ctx.db
      .query("vendors")
      .withIndex("byParentVendor", (q) =>
        q.eq("parentVendorId", args.productoraId),
      )
      .collect();

    return await Promise.all(
      proveedores.map(async (p) => {
        const staff = await ctx.db
          .query("staff")
          .withIndex("byVendor", (q) => q.eq("vendorId", p._id))
          .first();

        let ownerName: string | undefined;
        let ownerEmail: string | undefined;
        if (staff !== null) {
          const user = await ctx.db.get(staff.userId);
          ownerName = user?.name;
          ownerEmail = user?.email;
        }

        const pendingInvite = (
          await ctx.db
            .query("invitations")
            .withIndex("byVendor", (q) => q.eq("vendorId", p._id))
            .collect()
        ).find((i) => i.status === "pending");

        const links = await ctx.db
          .query("eventProveedores")
          .withIndex("byProveedor", (q) => q.eq("proveedorVendorId", p._id))
          .collect();

        return {
          vendorId: p._id,
          name: p.name,
          slug: p.slug,
          vendorType: p.vendorType,
          status: staff !== null ? ("active" as const) : ("pending" as const),
          ownerName: ownerName ?? pendingInvite?.name,
          ownerEmail: ownerEmail ?? pendingInvite?.email,
          eventCount: links.length,
        };
      }),
    );
  },
});

/** Proveedores linked to a specific event. */
export const listForEvent = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (event === null) return [];
    await requirePermission(ctx, event.productoraId, "events.manage");

    const links = await ctx.db
      .query("eventProveedores")
      .withIndex("byEvent", (q) => q.eq("eventId", args.eventId))
      .collect();

    return await Promise.all(
      links.map(async (link) => {
        const proveedor = await ctx.db.get(link.proveedorVendorId);
        return {
          linkId: link._id,
          vendorId: link.proveedorVendorId,
          name: proveedor?.name ?? "Proveedor",
          slug: proveedor?.slug ?? "",
        };
      }),
    );
  },
});

// ---------------------------------------------------------------------------
// Mutations: event <-> proveedor linking
// ---------------------------------------------------------------------------

export const linkToEvent = mutation({
  args: { eventId: v.id("events"), proveedorVendorId: v.id("vendors") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (event === null) throw new Error("El evento no existe");
    const { user } = await requirePermission(
      ctx,
      event.productoraId,
      "events.manage",
    );

    const proveedor = await ctx.db.get(args.proveedorVendorId);
    if (proveedor === null || proveedor.parentVendorId !== event.productoraId) {
      throw new Error("El proveedor no pertenece a esta productora");
    }

    const existing = await ctx.db
      .query("eventProveedores")
      .withIndex("byEventAndProveedor", (q) =>
        q.eq("eventId", args.eventId).eq("proveedorVendorId", args.proveedorVendorId),
      )
      .unique();
    if (existing !== null) return null; // already linked

    await ctx.db.insert("eventProveedores", {
      eventId: args.eventId,
      proveedorVendorId: args.proveedorVendorId,
      linkedBy: user._id,
    });
    return null;
  },
});

export const unlinkFromEvent = mutation({
  args: { eventId: v.id("events"), proveedorVendorId: v.id("vendors") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (event === null) return null;
    await requirePermission(ctx, event.productoraId, "events.manage");

    const link = await ctx.db
      .query("eventProveedores")
      .withIndex("byEventAndProveedor", (q) =>
        q.eq("eventId", args.eventId).eq("proveedorVendorId", args.proveedorVendorId),
      )
      .unique();
    if (link !== null) await ctx.db.delete(link._id);
    return null;
  },
});

// ---------------------------------------------------------------------------
// Internal mutations (create proveedor vendor + reserve invite)
// ---------------------------------------------------------------------------

export const reserveProveedor = internalMutation({
  args: {
    productoraId: v.id("vendors"),
    name: v.string(),
    email: v.string(),
    responsibleName: v.optional(v.string()),
  },
  returns: v.union(
    v.object({
      kind: v.literal("added_existing"),
      vendorId: v.id("vendors"),
    }),
    v.object({
      kind: v.literal("pending"),
      vendorId: v.id("vendors"),
      invitationId: v.id("invitations"),
    }),
  ),
  handler: async (ctx, args) => {
    const { user, vendor } = await requirePermission(
      ctx,
      args.productoraId,
      "proveedores.manage",
    );
    if (vendor.vendorType !== "productora") {
      throw new Error("Solo las productoras pueden crear proveedores");
    }

    const name = args.name.trim();
    if (name === "") throw new Error("El nombre del proveedor es obligatorio");
    const email = normalizeEmail(args.email);

    // Unique slug.
    const root = baseSlug(name);
    let slug = root;
    let attempt = 0;
    while (
      (await ctx.db
        .query("vendors")
        .withIndex("bySlug", (q) => q.eq("slug", slug))
        .unique()) !== null
    ) {
      attempt += 1;
      slug = `${root}-${attempt}`;
      if (attempt > 50) {
        slug = `${root}-${Date.now().toString(36)}`;
        break;
      }
    }

    const vendorId = await ctx.db.insert("vendors", {
      name,
      slug,
      ownerId: user._id, // legacy placeholder; real access is via staff
      vendorType: "local",
      parentVendorId: args.productoraId,
      active: true,
      config: {
        autoAcceptOrders: false,
        preparationTimeDefault: 15,
        paymentMethods: ["cash"],
        whatsappNotifications: false,
      },
      lastOrderNumber: 0,
    });

    // If the invited email already has a Ventho account, grant owner access now.
    const existingUser = await ctx.db
      .query("users")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .first();

    if (existingUser !== null) {
      await ctx.db.insert("staff", {
        userId: existingUser._id,
        vendorId,
        role: "owner",
        invitedBy: user._id,
        acceptedAt: Date.now(),
      });
      return { kind: "added_existing" as const, vendorId };
    }

    const invitationId = await ctx.db.insert("invitations", {
      vendorId,
      email,
      // The invitation name is the responsible person, not the business.
      name: args.responsibleName?.trim() || undefined,
      role: "owner",
      status: "pending",
      invitedBy: user._id,
      createdAt: Date.now(),
    });

    return { kind: "pending" as const, vendorId, invitationId };
  },
});

/** Roll back a half-created proveedor when the Clerk email fails. */
export const rollbackProveedor = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    invitationId: v.optional(v.id("invitations")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.invitationId) await ctx.db.delete(args.invitationId);
    await ctx.db.delete(args.vendorId);
    return null;
  },
});

/**
 * Send the Clerk invitation email for a freshly reserved (pending) proveedor.
 * Rolls back the vendor + invitation if Clerk is misconfigured or fails.
 * Shared by createProveedor and convertApplicationToProveedor.
 */
async function sendProveedorClerkInvite(
  ctx: ActionCtx,
  reservation: { vendorId: Id<"vendors">; invitationId: Id<"invitations"> },
  email: string,
): Promise<void> {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    await ctx.runMutation(internal.proveedores.rollbackProveedor, {
      vendorId: reservation.vendorId,
      invitationId: reservation.invitationId,
    });
    throw new Error(
      "Falta configurar CLERK_SECRET_KEY en el servidor para enviar invitaciones",
    );
  }

  const appUrl = process.env.APP_URL;
  const body: Record<string, unknown> = {
    email_address: email,
    notify: true,
    public_metadata: { vendorId: reservation.vendorId, role: "owner" },
  };
  if (appUrl) {
    body.redirect_url = `${appUrl.replace(/\/$/, "")}/sign-up`;
  }

  let res: Response;
  try {
    res = await fetch(`${CLERK_API}/invitations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    await ctx.runMutation(internal.proveedores.rollbackProveedor, {
      vendorId: reservation.vendorId,
      invitationId: reservation.invitationId,
    });
    throw new Error(
      `No se pudo contactar a Clerk: ${err instanceof Error ? err.message : "error desconocido"}`,
    );
  }

  if (!res.ok) {
    await ctx.runMutation(internal.proveedores.rollbackProveedor, {
      vendorId: reservation.vendorId,
      invitationId: reservation.invitationId,
    });
    const text = await res.text().catch(() => "");
    let message = "No se pudo enviar la invitación";
    try {
      const parsed = JSON.parse(text);
      message = parsed?.errors?.[0]?.message ?? message;
    } catch {
      // keep default
    }
    throw new Error(message);
  }

  const data = (await res.json()) as { id?: string };
  if (data.id) {
    await ctx.runMutation(internal.invitations.attachClerkInvitationId, {
      invitationId: reservation.invitationId,
      clerkInvitationId: data.id,
    });
  }
}

// ---------------------------------------------------------------------------
// Action: create proveedor + send invitation email via Clerk
// ---------------------------------------------------------------------------

export const createProveedor = action({
  args: {
    productoraId: v.id("vendors"),
    name: v.string(),
    email: v.string(),
    responsibleName: v.optional(v.string()),
  },
  returns: v.object({
    status: v.union(v.literal("added"), v.literal("invited")),
    vendorId: v.id("vendors"),
  }),
  handler: async (
    ctx,
    args,
  ): Promise<{ status: "added" | "invited"; vendorId: Id<"vendors"> }> => {
    const email = normalizeEmail(args.email);
    if (!EMAIL_RE.test(email)) {
      throw new Error("El correo no tiene un formato válido");
    }

    const reservation:
      | { kind: "added_existing"; vendorId: Id<"vendors"> }
      | { kind: "pending"; vendorId: Id<"vendors">; invitationId: Id<"invitations"> } =
      await ctx.runMutation(internal.proveedores.reserveProveedor, {
        productoraId: args.productoraId,
        name: args.name,
        email,
        responsibleName: args.responsibleName,
      });

    if (reservation.kind === "added_existing") {
      return { status: "added" as const, vendorId: reservation.vendorId };
    }

    await sendProveedorClerkInvite(
      ctx,
      { vendorId: reservation.vendorId, invitationId: reservation.invitationId },
      email,
    );

    return { status: "invited" as const, vendorId: reservation.vendorId };
  },
});

// ---------------------------------------------------------------------------
// Action: convert an accepted public lead (licitación postulación) into a
// proveedor of the productora — reuses reserveProveedor + Clerk invite.
// ---------------------------------------------------------------------------

export const convertApplicationToProveedor = action({
  args: { applicationId: v.id("licitacionApplications") },
  returns: v.object({
    status: v.union(v.literal("added"), v.literal("invited")),
    vendorId: v.id("vendors"),
  }),
  handler: async (
    ctx,
    args,
  ): Promise<{ status: "added" | "invited"; vendorId: Id<"vendors"> }> => {
    const info: {
      productoraId: Id<"vendors">;
      name: string;
      email: string;
      responsibleName?: string;
    } = await ctx.runQuery(internal.licitaciones.applicationConversionInfo, {
      applicationId: args.applicationId,
    });

    const reservation:
      | { kind: "added_existing"; vendorId: Id<"vendors"> }
      | { kind: "pending"; vendorId: Id<"vendors">; invitationId: Id<"invitations"> } =
      await ctx.runMutation(internal.proveedores.reserveProveedor, {
        productoraId: info.productoraId,
        name: info.name,
        email: info.email,
        responsibleName: info.responsibleName,
      });

    if (reservation.kind === "added_existing") {
      await ctx.runMutation(internal.licitaciones.linkApplicationToProveedor, {
        applicationId: args.applicationId,
        proveedorVendorId: reservation.vendorId,
      });
      return { status: "added" as const, vendorId: reservation.vendorId };
    }

    // Send the invite first; if it fails it rolls back the vendor, so we only
    // link the application once the proveedor is durably created.
    await sendProveedorClerkInvite(
      ctx,
      { vendorId: reservation.vendorId, invitationId: reservation.invitationId },
      info.email,
    );
    await ctx.runMutation(internal.licitaciones.linkApplicationToProveedor, {
      applicationId: args.applicationId,
      proveedorVendorId: reservation.vendorId,
    });

    return { status: "invited" as const, vendorId: reservation.vendorId };
  },
});
