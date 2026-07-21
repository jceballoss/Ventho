import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { requirePermission } from "./authHelpers";
import { resolveEventByPublicSlug, buildEventSlug } from "./eventSlug";

const mapPoint = v.object({ x: v.number(), y: v.number() });

const mapShape = v.object({
  id: v.string(),
  type: v.union(v.literal("zone"), v.literal("rect"), v.literal("path")),
  color: v.string(),
  points: v.array(mapPoint),
  rotation: v.optional(v.number()),
});

const mapDecoration = v.object({
  id: v.string(),
  kind: v.union(
    v.literal("tree"),
    v.literal("water"),
    v.literal("stage"),
    v.literal("bathroom"),
    v.literal("entrance"),
    v.literal("exit"),
    v.literal("bar"),
    v.literal("firstaid"),
    v.literal("cashier"),
    v.literal("parking"),
  ),
  x: v.number(),
  y: v.number(),
});

const proveedorPosition = v.object({
  proveedorVendorId: v.id("vendors"),
  x: v.number(),
  y: v.number(),
});

async function assertEventAccess(
  ctx: Parameters<typeof requirePermission>[0],
  eventId: Id<"events">,
) {
  const event = await ctx.db.get(eventId);
  if (event === null) throw new Error("El evento no existe");
  const result = await requirePermission(ctx, event.productoraId, "events.manage");
  if (result.vendor.vendorType !== "productora") {
    throw new Error("Solo las productoras pueden gestionar eventos");
  }
  return { event, ...result };
}

async function loadProveedoresForEvent(ctx: Parameters<typeof requirePermission>[0], eventId: Id<"events">) {
  const links = await ctx.db
    .query("eventProveedores")
    .withIndex("byEvent", (q) => q.eq("eventId", eventId))
    .collect();

  return await Promise.all(
    links.map(async (link) => {
      const vendor = await ctx.db.get(link.proveedorVendorId);
      if (vendor === null) return null;
      return {
        linkId: link._id,
        vendorId: vendor._id,
        name: vendor.name,
        slug: vendor.slug,
        mapX: link.mapX,
        mapY: link.mapY,
      };
    }),
  ).then((rows) => rows.filter((r) => r !== null));
}

export const getForEditor = query({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { event } = await assertEventAccess(ctx, args.eventId);

    const mapDoc = await ctx.db
      .query("eventMaps")
      .withIndex("byEvent", (q) => q.eq("eventId", args.eventId))
      .unique();

    const proveedores = await loadProveedoresForEvent(ctx, args.eventId);

    return {
      event: {
        _id: event._id,
        name: event.name,
        slug: event.slug ?? buildEventSlug(event.name, event._id),
        address: event.address,
        startsAt: event.startsAt,
      },
      theme: mapDoc?.theme ?? event.mapTheme ?? "pasto",
      published: mapDoc?.published ?? event.mapPublished ?? false,
      shapes: mapDoc?.shapes ?? [],
      decorations: mapDoc?.decorations ?? [],
      proveedores,
    };
  },
});

export const save = mutation({
  args: {
    eventId: v.id("events"),
    theme: v.string(),
    published: v.boolean(),
    shapes: v.array(mapShape),
    decorations: v.array(mapDecoration),
    positions: v.array(proveedorPosition),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await assertEventAccess(ctx, args.eventId);

    const existing = await ctx.db
      .query("eventMaps")
      .withIndex("byEvent", (q) => q.eq("eventId", args.eventId))
      .unique();

    if (existing === null) {
      await ctx.db.insert("eventMaps", {
        eventId: args.eventId,
        theme: args.theme,
        published: args.published,
        shapes: args.shapes,
        decorations: args.decorations,
      });
    } else {
      await ctx.db.patch(existing._id, {
        theme: args.theme,
        published: args.published,
        shapes: args.shapes,
        decorations: args.decorations,
      });
    }

    await ctx.db.patch(args.eventId, {
      mapTheme: args.theme,
      mapPublished: args.published,
    });

    for (const pos of args.positions) {
      const link = await ctx.db
        .query("eventProveedores")
        .withIndex("byEventAndProveedor", (q) =>
          q.eq("eventId", args.eventId).eq("proveedorVendorId", pos.proveedorVendorId),
        )
        .unique();
      if (link !== null) {
        await ctx.db.patch(link._id, { mapX: pos.x, mapY: pos.y });
      }
    }

    return null;
  },
});

export const getPublicBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const event = await resolveEventByPublicSlug(ctx, args.slug);
    if (event === null) return null;

    const slug = event.slug ?? buildEventSlug(event.name, event._id);

    const mapDoc = await ctx.db
      .query("eventMaps")
      .withIndex("byEvent", (q) => q.eq("eventId", event._id))
      .unique();

    const published = mapDoc?.published ?? event.mapPublished ?? false;

    const proveedorLinks = await ctx.db
      .query("eventProveedores")
      .withIndex("byEvent", (q) => q.eq("eventId", event._id))
      .collect();

    const proveedores = (
      await Promise.all(
        proveedorLinks.map(async (link) => {
          const vendor = await ctx.db.get(link.proveedorVendorId);
          if (vendor === null || !vendor.active) return null;
          return {
            vendorId: vendor._id,
            name: vendor.name,
            slug: vendor.slug,
            mapX: link.mapX,
            mapY: link.mapY,
          };
        }),
      )
    ).filter((p) => p !== null);

    return {
      event: {
        name: event.name,
        slug,
        address: event.address,
        startsAt: event.startsAt,
      },
      mapPublished: published,
      map:
        published && mapDoc !== null
          ? {
              theme: mapDoc.theme,
              shapes: mapDoc.shapes,
              decorations: mapDoc.decorations,
              proveedores: proveedores.filter(
                (p) => p.mapX !== undefined && p.mapY !== undefined,
              ),
            }
          : null,
    };
  },
});
