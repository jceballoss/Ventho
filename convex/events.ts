import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requirePermission } from "./authHelpers";
import { buildEventSlug, resolveEventByPublicSlug } from "./eventSlug";

/**
 * Events owned by a productora. Only "productora" vendors can own events.
 */

async function assertProductora(
  ctx: Parameters<typeof requirePermission>[0],
  productoraId: Parameters<typeof requirePermission>[1],
) {
  const result = await requirePermission(ctx, productoraId, "events.manage");
  if (result.vendor.vendorType !== "productora") {
    throw new Error("Solo las productoras pueden gestionar eventos");
  }
  return result;
}

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const getLogoUrl = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event?.logoStorageId) return null;
    return await ctx.storage.getUrl(event.logoStorageId);
  },
});

export const listByProductora = query({
  args: { productoraId: v.id("vendors") },
  handler: async (ctx, args) => {
    await assertProductora(ctx, args.productoraId);

    const events = await ctx.db
      .query("events")
      .withIndex("byProductora", (q) => q.eq("productoraId", args.productoraId))
      .collect();

    // Soonest first.
    return events.toSorted((a, b) => a.startsAt - b.startsAt);
  },
});

export const getById = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (event === null) return null;
    await assertProductora(ctx, event.productoraId);
    return event;
  },
});

export const create = mutation({
  args: {
    productoraId: v.id("vendors"),
    name: v.string(),
    startsAt: v.number(),
    address: v.string(),
    addressLat: v.optional(v.number()),
    addressLng: v.optional(v.number()),
    expectedAttendees: v.optional(v.number()),
    logoStorageId: v.optional(v.id("_storage")),
  },
  returns: v.id("events"),
  handler: async (ctx, args) => {
    const { user } = await assertProductora(ctx, args.productoraId);

    const name = args.name.trim();
    const address = args.address.trim();
    if (name === "") throw new Error("El nombre del evento es obligatorio");
    if (address === "") throw new Error("La dirección es obligatoria");

    const eventId = await ctx.db.insert("events", {
      productoraId: args.productoraId,
      name,
      slug: undefined,
      startsAt: args.startsAt,
      address,
      addressLat: args.addressLat,
      addressLng: args.addressLng,
      expectedAttendees: args.expectedAttendees,
      logoStorageId: args.logoStorageId,
      createdBy: user._id,
    });

    await ctx.db.patch(eventId, { slug: buildEventSlug(name, eventId) });

    return eventId;
  },
});

export const update = mutation({
  args: {
    eventId: v.id("events"),
    name: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    address: v.optional(v.string()),
    addressLat: v.optional(v.number()),
    addressLng: v.optional(v.number()),
    expectedAttendees: v.optional(v.number()),
    logoStorageId: v.optional(v.id("_storage")),
    // Clears the event logo (patching a field to undefined deletes it).
    removeLogo: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (event === null) throw new Error("El evento no existe");
    await assertProductora(ctx, event.productoraId);

    const patch: Record<string, unknown> = {};
    if (args.logoStorageId !== undefined) patch.logoStorageId = args.logoStorageId;
    if (args.removeLogo) patch.logoStorageId = undefined;
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (name === "") throw new Error("El nombre del evento es obligatorio");
      patch.name = name;
      patch.slug = buildEventSlug(name, args.eventId);
    }
    if (args.address !== undefined) {
      const address = args.address.trim();
      if (address === "") throw new Error("La dirección es obligatoria");
      patch.address = address;
    }
    if (args.startsAt !== undefined) patch.startsAt = args.startsAt;
    if (args.addressLat !== undefined) patch.addressLat = args.addressLat;
    if (args.addressLng !== undefined) patch.addressLng = args.addressLng;
    if (args.expectedAttendees !== undefined) {
      patch.expectedAttendees = args.expectedAttendees;
    }

    await ctx.db.patch(args.eventId, patch);
    return null;
  },
});

export const remove = mutation({
  args: { eventId: v.id("events") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (event === null) return null;
    await assertProductora(ctx, event.productoraId);

    const licitaciones = await ctx.db
      .query("licitaciones")
      .withIndex("byEvent", (q) => q.eq("eventId", args.eventId))
      .first();
    if (licitaciones !== null) {
      throw new Error(
        "No se puede eliminar: el evento tiene licitaciones asociadas",
      );
    }

    // Clean up proveedor links for this event.
    const links = await ctx.db
      .query("eventProveedores")
      .withIndex("byEvent", (q) => q.eq("eventId", args.eventId))
      .collect();
    for (const link of links) {
      await ctx.db.delete(link._id);
    }

    const mapDoc = await ctx.db
      .query("eventMaps")
      .withIndex("byEvent", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (mapDoc !== null) {
      await ctx.db.delete(mapDoc._id);
    }

    await ctx.db.delete(args.eventId);
    return null;
  },
});

/**
 * Public landing for an event: the event header plus its comercios (directory)
 * and an aggregated list of active promotions across those comercios.
 */
export const getPublicLanding = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const event = await resolveEventByPublicSlug(ctx, args.slug);
    if (event === null) return null;

    const slug = event.slug ?? buildEventSlug(event.name, event._id);
    const logoUrl = event.logoStorageId
      ? await ctx.storage.getUrl(event.logoStorageId)
      : null;

    const now = Date.now();

    const links = await ctx.db
      .query("eventProveedores")
      .withIndex("byEvent", (q) => q.eq("eventId", event._id))
      .collect();

    const comerciosRaw = (
      await Promise.all(
        links.map(async (link) => {
          const vendor = await ctx.db.get(link.proveedorVendorId);
          if (vendor === null || !vendor.active) return null;

          // Card image: cover first, logo as fallback.
          const imageUrl = vendor.coverStorageId
            ? await ctx.storage.getUrl(vendor.coverStorageId)
            : vendor.logoStorageId
              ? await ctx.storage.getUrl(vendor.logoStorageId)
              : null;

          // Open = has an active session.
          const activeSession = await ctx.db
            .query("vendorSessions")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", vendor._id).eq("status", "active"),
            )
            .first();

          // Active promotions within their window.
          const promotions = await ctx.db
            .query("promotions")
            .withIndex("byVendor", (q) => q.eq("vendorId", vendor._id))
            .collect();
          const activePromos = promotions.filter(
            (p) =>
              p.active &&
              p.startsAt <= now &&
              (p.endsAt === undefined || p.endsAt >= now),
          );

          return {
            vendorId: vendor._id,
            name: vendor.name,
            slug: vendor.slug,
            description: vendor.description ?? null,
            imageUrl,
            open: activeSession !== null,
            rubroId: vendor.rubroId ?? null,
            promos: activePromos.map((p) => ({
              name: p.name,
              discountType: p.discountType,
              discountValue: p.discountValue,
            })),
          };
        }),
      )
    ).filter((c): c is NonNullable<typeof c> => c !== null);

    // Open comercios first, then alphabetical.
    comerciosRaw.sort((a, b) => {
      if (a.open !== b.open) return a.open ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    // Derive the rubros (categories) actually present among the comercios.
    const rubroIds = [
      ...new Set(
        comerciosRaw
          .map((c) => c.rubroId)
          .filter((id): id is NonNullable<typeof id> => id !== null),
      ),
    ];
    const rubroDocs = await Promise.all(rubroIds.map((id) => ctx.db.get(id)));
    const categories = rubroDocs
      .filter((r): r is NonNullable<typeof r> => r !== null && r.active)
      .map((r) => ({
        id: r._id,
        name: r.name,
        slug: r.slug,
        iconKey: r.iconKey ?? null,
        sortOrder: r.sortOrder,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Aggregate a promo slider across comercios.
    const promos = comerciosRaw.flatMap((c) =>
      c.promos.map((p) => ({
        vendorId: c.vendorId,
        vendorSlug: c.slug,
        comercioName: c.name,
        imageUrl: c.imageUrl,
        name: p.name,
        discountType: p.discountType,
        discountValue: p.discountValue,
      })),
    );

    const comercios = comerciosRaw.map(({ promos: _promos, ...c }) => ({
      ...c,
      hasPromo: _promos.length > 0,
    }));

    return {
      event: {
        name: event.name,
        slug,
        address: event.address,
        startsAt: event.startsAt,
        logoUrl,
      },
      categories,
      comercios,
      promos,
    };
  },
});
