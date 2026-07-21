import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id, Doc } from "./_generated/dataModel";
import { requirePermission, getAuthUser, getStaffMembership } from "./authHelpers";
import { canPerform } from "./permissions";
import { buildLicitacionSlug, resolveLicitacionByPublicSlug } from "./licitacionSlug";

/**
 * Licitaciones (tenders) published by a productora for an event. Proveedores
 * apply via licitacionApplications. Public SEO site consumes listPublic /
 * getPublicBySlug / applyPublic (no auth).
 */

const publicEventValidator = v.object({
  name: v.string(),
  startsAt: v.number(),
  address: v.string(),
  expectedAttendees: v.optional(v.number()),
});

const publicLicitacionListItemValidator = v.object({
  _id: v.id("licitaciones"),
  slug: v.string(),
  title: v.optional(v.string()),
  body: v.string(),
  status: v.union(
    v.literal("published"),
    v.literal("closed"),
  ),
  deadline: v.optional(v.number()),
  publishedAt: v.optional(v.number()),
  closedAt: v.optional(v.number()),
  productoraName: v.string(),
  productoraLogoUrl: v.optional(v.string()),
  event: publicEventValidator,
});

const publicLicitacionDetailValidator = v.object({
  _id: v.id("licitaciones"),
  slug: v.string(),
  title: v.optional(v.string()),
  body: v.string(),
  status: v.union(
    v.literal("published"),
    v.literal("closed"),
  ),
  deadline: v.optional(v.number()),
  publishedAt: v.optional(v.number()),
  closedAt: v.optional(v.number()),
  productoraName: v.string(),
  productoraSlug: v.string(),
  productoraLogoUrl: v.optional(v.string()),
  productoraDescription: v.optional(v.string()),
  event: publicEventValidator,
  acceptsApplications: v.boolean(),
});

async function assertProductora(
  ctx: Parameters<typeof requirePermission>[0],
  productoraId: Parameters<typeof requirePermission>[1],
) {
  const result = await requirePermission(
    ctx,
    productoraId,
    "licitaciones.manage",
  );
  if (result.vendor.vendorType !== "productora") {
    throw new Error("Solo las productoras pueden gestionar licitaciones");
  }
  return result;
}

function isAcceptingApplications(
  licitacion: {
    status: "draft" | "published" | "closed";
    deadline?: number;
  },
  now = Date.now(),
): boolean {
  if (licitacion.status !== "published") return false;
  if (licitacion.deadline != null && licitacion.deadline <= now) return false;
  return true;
}

async function mapPublicLicitacionListItem(
  ctx: QueryCtx,
  licitacion: {
    _id: import("./_generated/dataModel").Id<"licitaciones">;
    productoraId: import("./_generated/dataModel").Id<"vendors">;
    eventId: import("./_generated/dataModel").Id<"events">;
    title?: string;
    body: string;
    slug?: string;
    status: "draft" | "published" | "closed";
    deadline?: number;
    publishedAt?: number;
    closedAt?: number;
  },
) {
  const [productora, event] = await Promise.all([
    ctx.db.get(licitacion.productoraId),
    ctx.db.get(licitacion.eventId),
  ]);
  if (productora === null || event === null) return null;

  const slug =
    licitacion.slug ??
    buildLicitacionSlug(licitacion.title, event.name, licitacion._id);

  const productoraLogoUrl =
    productora.logoStorageId != null
      ? await ctx.storage.getUrl(productora.logoStorageId)
      : undefined;

  return {
    _id: licitacion._id,
    slug,
    title: licitacion.title,
    body: licitacion.body,
    status: licitacion.status as "published" | "closed",
    deadline: licitacion.deadline,
    publishedAt: licitacion.publishedAt,
    closedAt: licitacion.closedAt,
    productoraName: productora.name,
    productoraLogoUrl: productoraLogoUrl ?? undefined,
    event: {
      name: event.name,
      startsAt: event.startsAt,
      address: event.address,
      expectedAttendees: event.expectedAttendees,
    },
  };
}

export const listByProductora = query({
  args: { productoraId: v.id("vendors") },
  handler: async (ctx, args) => {
    await assertProductora(ctx, args.productoraId);

    const rows = await ctx.db
      .query("licitaciones")
      .withIndex("byProductora", (q) => q.eq("productoraId", args.productoraId))
      .collect();

    const withEvent = await Promise.all(
      rows.map(async (l) => {
        const event = await ctx.db.get(l.eventId);
        const applications = await ctx.db
          .query("licitacionApplications")
          .withIndex("byLicitacion", (q) => q.eq("licitacionId", l._id))
          .collect();
        return {
          _id: l._id,
          title: l.title,
          body: l.body,
          slug: l.slug,
          status: l.status,
          deadline: l.deadline,
          publishedAt: l.publishedAt,
          closedAt: l.closedAt,
          createdAt: l._creationTime,
          eventId: l.eventId,
          eventName: event?.name ?? "Evento eliminado",
          eventStartsAt: event?.startsAt,
          applicationCount: applications.length,
        };
      }),
    );

    return withEvent.toSorted((a, b) => b.createdAt - a.createdAt);
  },
});

/** Public SEO site: all published licitaciones (no auth). */
export const listPublic = query({
  args: {},
  returns: v.array(publicLicitacionListItemValidator),
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("licitaciones")
      .withIndex("byStatus", (q) => q.eq("status", "published"))
      .collect();

    const mapped = await Promise.all(
      rows.map((l) => mapPublicLicitacionListItem(ctx, l)),
    );

    return mapped
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .toSorted(
        (a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0),
      );
  },
});

/** Public SEO site: licitación detail by slug (published or closed). */
export const getPublicBySlug = query({
  args: { slug: v.string() },
  returns: v.union(publicLicitacionDetailValidator, v.null()),
  handler: async (ctx, args) => {
    const slug = args.slug.trim();
    if (slug === "") return null;

    const licitacion = await resolveLicitacionByPublicSlug(ctx, slug);

    if (
      licitacion === null ||
      (licitacion.status !== "published" && licitacion.status !== "closed")
    ) {
      return null;
    }

    const [productora, event] = await Promise.all([
      ctx.db.get(licitacion.productoraId),
      ctx.db.get(licitacion.eventId),
    ]);
    if (productora === null || event === null) return null;

    const productoraLogoUrl =
      productora.logoStorageId != null
        ? await ctx.storage.getUrl(productora.logoStorageId)
        : undefined;

    return {
      _id: licitacion._id,
      slug: licitacion.slug ?? buildLicitacionSlug(licitacion.title, event.name, licitacion._id),
      title: licitacion.title,
      body: licitacion.body,
      status: licitacion.status as "published" | "closed",
      deadline: licitacion.deadline,
      publishedAt: licitacion.publishedAt,
      closedAt: licitacion.closedAt,
      productoraName: productora.name,
      productoraSlug: productora.slug,
      productoraLogoUrl: productoraLogoUrl ?? undefined,
      productoraDescription: productora.description,
      event: {
        name: event.name,
        startsAt: event.startsAt,
        address: event.address,
        expectedAttendees: event.expectedAttendees,
      },
      acceptsApplications: isAcceptingApplications(licitacion),
    };
  },
});

export const getById = query({
  args: { licitacionId: v.id("licitaciones") },
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) return null;
    await assertProductora(ctx, licitacion.productoraId);

    const event = await ctx.db.get(licitacion.eventId);
    return { ...licitacion, event };
  },
});

export const create = mutation({
  args: {
    productoraId: v.id("vendors"),
    eventId: v.id("events"),
    title: v.optional(v.string()),
    body: v.string(),
    deadline: v.optional(v.number()),
  },
  returns: v.id("licitaciones"),
  handler: async (ctx, args) => {
    const { user } = await assertProductora(ctx, args.productoraId);

    const event = await ctx.db.get(args.eventId);
    if (event === null || event.productoraId !== args.productoraId) {
      throw new Error("El evento no pertenece a esta productora");
    }

    return await ctx.db.insert("licitaciones", {
      productoraId: args.productoraId,
      eventId: args.eventId,
      title: args.title?.trim() || undefined,
      body: args.body,
      deadline: args.deadline,
      status: "draft",
      createdBy: user._id,
    });
  },
});

export const update = mutation({
  args: {
    licitacionId: v.id("licitaciones"),
    title: v.optional(v.string()),
    body: v.optional(v.string()),
    eventId: v.optional(v.id("events")),
    // Pass null to clear the deadline, a number to set it.
    deadline: v.optional(v.union(v.number(), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    await assertProductora(ctx, licitacion.productoraId);

    const patch: Record<string, unknown> = {};
    if (args.title !== undefined) patch.title = args.title.trim() || undefined;
    if (args.body !== undefined) patch.body = args.body;
    if (args.deadline !== undefined) {
      patch.deadline = args.deadline === null ? undefined : args.deadline;
    }
    if (args.eventId !== undefined) {
      const event = await ctx.db.get(args.eventId);
      if (event === null || event.productoraId !== licitacion.productoraId) {
        throw new Error("El evento no pertenece a esta productora");
      }
      patch.eventId = args.eventId;
    }

    await ctx.db.patch(args.licitacionId, patch);
    return null;
  },
});

export const publish = mutation({
  args: { licitacionId: v.id("licitaciones") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    await assertProductora(ctx, licitacion.productoraId);

    if (licitacion.body.trim() === "") {
      throw new Error("Agrega contenido antes de publicar");
    }
    if (licitacion.deadline != null && licitacion.deadline <= Date.now()) {
      throw new Error(
        "El tiempo límite ya pasó. Actualiza la fecha límite antes de publicar.",
      );
    }

    await ctx.db.patch(args.licitacionId, {
      status: "published",
      publishedAt: licitacion.publishedAt ?? Date.now(),
      closedAt: undefined,
      slug:
        licitacion.slug ??
        buildLicitacionSlug(
          licitacion.title,
          (await ctx.db.get(licitacion.eventId))?.name,
          args.licitacionId,
        ),
    });
    return null;
  },
});

/** Move a published or closed licitación back to draft (manual takedown). */
export const unpublish = mutation({
  args: { licitacionId: v.id("licitaciones") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    await assertProductora(ctx, licitacion.productoraId);

    await ctx.db.patch(args.licitacionId, {
      status: "draft",
      closedAt: undefined,
    });
    return null;
  },
});

/**
 * Cron-driven: close any published licitación whose deadline has passed.
 * "Bajar" = status closed, so it stops accepting postulaciones.
 */
export const closeExpired = internalMutation({
  args: {},
  returns: v.object({ closed: v.number() }),
  handler: async (ctx) => {
    const now = Date.now();
    const published = await ctx.db
      .query("licitaciones")
      .withIndex("byStatus", (q) => q.eq("status", "published"))
      .collect();

    let closed = 0;
    for (const lic of published) {
      if (lic.deadline != null && lic.deadline <= now) {
        await ctx.db.patch(lic._id, { status: "closed", closedAt: now });
        closed += 1;
      }
    }
    return { closed };
  },
});

export const remove = mutation({
  args: { licitacionId: v.id("licitaciones") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) return null;
    await assertProductora(ctx, licitacion.productoraId);

    const applications = await ctx.db
      .query("licitacionApplications")
      .withIndex("byLicitacion", (q) => q.eq("licitacionId", args.licitacionId))
      .collect();
    for (const app of applications) {
      await ctx.db.delete(app._id);
    }

    await ctx.db.delete(args.licitacionId);
    return null;
  },
});

// ---------------------------------------------------------------------------
// Postulaciones (applications)
// ---------------------------------------------------------------------------

/** List the postulaciones of a licitación (productora-side management view). */
export const listApplications = query({
  args: { licitacionId: v.id("licitaciones") },
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) return [];
    await assertProductora(ctx, licitacion.productoraId);

    const apps = await ctx.db
      .query("licitacionApplications")
      .withIndex("byLicitacion", (q) => q.eq("licitacionId", args.licitacionId))
      .collect();

    const withProveedor = await Promise.all(
      apps.map(async (a) => {
        const proveedor =
          a.proveedorVendorId != null
            ? await ctx.db.get(a.proveedorVendorId)
            : null;
        const displayName =
          proveedor?.name ??
          a.companyName?.trim() ??
          a.contactName?.trim() ??
          "Postulante";
        return {
          _id: a._id,
          proveedorVendorId: a.proveedorVendorId,
          proveedorName: displayName,
          contactName: a.contactName,
          contactEmail: a.contactEmail,
          contactPhone: a.contactPhone,
          companyName: a.companyName,
          message: a.message,
          status: a.status,
          rejectionReason: a.rejectionReason,
          source: a.source ?? "self",
          createdAt: a.createdAt,
        };
      }),
    );

    return withProveedor.toSorted((a, b) => b.createdAt - a.createdAt);
  },
});

/** Productora adds a postulación manually for one of its proveedores. */
export const addManualApplication = mutation({
  args: {
    licitacionId: v.id("licitaciones"),
    proveedorVendorId: v.id("vendors"),
    message: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    await assertProductora(ctx, licitacion.productoraId);

    const proveedor = await ctx.db.get(args.proveedorVendorId);
    if (
      proveedor === null ||
      proveedor.parentVendorId !== licitacion.productoraId
    ) {
      throw new Error("El proveedor no pertenece a esta productora");
    }

    const existing = await ctx.db
      .query("licitacionApplications")
      .withIndex("byLicitacionAndProveedor", (q) =>
        q
          .eq("licitacionId", args.licitacionId)
          .eq("proveedorVendorId", args.proveedorVendorId),
      )
      .unique();
    if (existing !== null) {
      throw new Error("Este proveedor ya está postulado a esta licitación");
    }

    await ctx.db.insert("licitacionApplications", {
      licitacionId: args.licitacionId,
      proveedorVendorId: args.proveedorVendorId,
      message: args.message?.trim() || undefined,
      status: "pending",
      source: "manual",
      createdAt: Date.now(),
    });
    return null;
  },
});

export const acceptApplication = mutation({
  args: { applicationId: v.id("licitacionApplications") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const app = await ctx.db.get(args.applicationId);
    if (app === null) throw new Error("La postulación no existe");
    const licitacion = await ctx.db.get(app.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    const { vendor } = await assertProductora(ctx, licitacion.productoraId);

    await ctx.db.patch(args.applicationId, {
      status: "accepted",
      rejectionReason: undefined,
    });

    if (app.contactEmail) {
      const event = await ctx.db.get(licitacion.eventId);
      await ctx.scheduler.runAfter(0, internal.email.sendApplicationAccepted, {
        to: app.contactEmail,
        applicantName:
          app.contactName?.trim() || app.companyName?.trim() || "Hola",
        licitacionTitle: licitacion.title ?? event?.name ?? "tu licitación",
        productoraName: vendor.name,
      });
    }
    return null;
  },
});

export const rejectApplication = mutation({
  args: {
    applicationId: v.id("licitacionApplications"),
    reason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const app = await ctx.db.get(args.applicationId);
    if (app === null) throw new Error("La postulación no existe");
    const licitacion = await ctx.db.get(app.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    const { vendor } = await assertProductora(ctx, licitacion.productoraId);

    const reason = args.reason?.trim() || undefined;
    await ctx.db.patch(args.applicationId, {
      status: "rejected",
      rejectionReason: reason,
    });

    if (app.contactEmail) {
      const event = await ctx.db.get(licitacion.eventId);
      await ctx.scheduler.runAfter(0, internal.email.sendApplicationRejected, {
        to: app.contactEmail,
        applicantName:
          app.contactName?.trim() || app.companyName?.trim() || "Hola",
        licitacionTitle: licitacion.title ?? event?.name ?? "tu licitación",
        productoraName: vendor.name,
        reason,
      });
    }
    return null;
  },
});

/** Public SEO site: proveedor postula sin cuenta (lead). */
export const applyPublic = mutation({
  args: {
    slug: v.string(),
    contactName: v.string(),
    contactEmail: v.string(),
    contactPhone: v.optional(v.string()),
    companyName: v.optional(v.string()),
    message: v.optional(v.string()),
    /** Honeypot — must stay empty. Bots often fill hidden fields. */
    website: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.website != null && args.website.trim() !== "") {
      return null;
    }

    const slug = args.slug.trim();
    const contactName = args.contactName.trim();
    const contactEmail = args.contactEmail.trim().toLowerCase();

    if (slug === "") throw new Error("Licitación inválida");
    if (contactName === "") throw new Error("Ingresa tu nombre");
    if (contactEmail === "" || !contactEmail.includes("@")) {
      throw new Error("Ingresa un email válido");
    }

    const licitacion = await resolveLicitacionByPublicSlug(ctx, slug);

    if (licitacion === null) {
      throw new Error("La licitación no existe o no está publicada");
    }
    if (!isAcceptingApplications(licitacion)) {
      throw new Error("Esta licitación ya no acepta postulaciones");
    }

    // Persist slug if missing (legacy rows published before backfill).
    if (licitacion.slug == null || licitacion.slug === "") {
      const event = await ctx.db.get(licitacion.eventId);
      await ctx.db.patch(licitacion._id, {
        slug: buildLicitacionSlug(licitacion.title, event?.name, licitacion._id),
      });
    }

    const existingByEmail = await ctx.db
      .query("licitacionApplications")
      .withIndex("byLicitacion", (q) => q.eq("licitacionId", licitacion._id))
      .collect();

    const duplicate = existingByEmail.find(
      (app) =>
        app.contactEmail?.toLowerCase() === contactEmail &&
        app.proveedorVendorId == null,
    );
    if (duplicate != null) {
      throw new Error("Ya enviaste una postulación con este email");
    }

    await ctx.db.insert("licitacionApplications", {
      licitacionId: licitacion._id,
      contactName,
      contactEmail,
      contactPhone: args.contactPhone?.trim() || undefined,
      companyName: args.companyName?.trim() || undefined,
      message: args.message?.trim() || undefined,
      status: "pending",
      source: "public",
      createdAt: Date.now(),
    });

    const productora = await ctx.db.get(licitacion.productoraId);
    if (productora !== null) {
      const event = await ctx.db.get(licitacion.eventId);
      const licTitle = licitacion.title ?? event?.name ?? "tu licitación";

      await notifyProductoraNewApplication(ctx, {
        productora,
        licitacionId: licitacion._id,
        licTitle,
        applicantLabel: args.companyName?.trim() || contactName,
      });

      // Confirmation email to the public applicant.
      await ctx.scheduler.runAfter(0, internal.email.sendApplicationReceived, {
        to: contactEmail,
        applicantName: contactName,
        licitacionTitle: licTitle,
        productoraName: productora.name,
      });
    }

    return null;
  },
});

/**
 * Notify the productora's staff that manage licitaciones that a new
 * postulación arrived. Recipients = owner + any staff whose role can perform
 * `licitaciones.manage` (forward-compatible with future manager roles).
 */
async function notifyProductoraNewApplication(
  ctx: MutationCtx,
  opts: {
    productora: Doc<"vendors">;
    licitacionId: Id<"licitaciones">;
    licTitle: string;
    applicantLabel: string;
  },
): Promise<void> {
  const staffRows = await ctx.db
    .query("staff")
    .withIndex("byVendor", (q) => q.eq("vendorId", opts.productora._id))
    .take(50);

  const recipientIds = new Set<Id<"users">>([opts.productora.ownerId]);
  for (const member of staffRows) {
    if (canPerform(member.role, "productora", "licitaciones.manage")) {
      recipientIds.add(member.userId);
    }
  }

  for (const userId of recipientIds) {
    await ctx.runMutation(internal.notifications.enqueue, {
      userId,
      licitacionId: opts.licitacionId,
      type: "in_app",
      title: "Nueva postulación",
      body: `${opts.applicantLabel} se postuló a ${opts.licTitle}`,
    });
  }
}

// ---------------------------------------------------------------------------
// Proveedor-facing: discover and apply to licitaciones from inside the app
// ---------------------------------------------------------------------------

/**
 * Open licitaciones a logged-in proveedor (gastronomic vendor) can apply to.
 * - Proveedor created by a productora (has parentVendorId) → only that
 *   productora's published licitaciones.
 * - Independent proveedor (no parentVendorId) → all published licitaciones
 *   across every productora.
 */
export const listOpenForProveedor = query({
  args: { proveedorVendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) return [];

    const membership = await getStaffMembership(
      ctx,
      auth.user._id,
      args.proveedorVendorId,
    );
    if (membership === null) return [];

    const proveedor = await ctx.db.get(args.proveedorVendorId);
    if (proveedor === null || proveedor.vendorType === "productora") return [];

    const parentId = proveedor.parentVendorId;
    const rows =
      parentId != null
        ? await ctx.db
            .query("licitaciones")
            .withIndex("byProductora", (q) => q.eq("productoraId", parentId))
            .take(100)
        : await ctx.db
            .query("licitaciones")
            .withIndex("byStatus", (q) => q.eq("status", "published"))
            .take(100);

    const now = Date.now();
    const published = rows.filter((l) => l.status === "published");

    const mapped = await Promise.all(
      published.map(async (l) => {
        const [event, productora, application] = await Promise.all([
          ctx.db.get(l.eventId),
          ctx.db.get(l.productoraId),
          ctx.db
            .query("licitacionApplications")
            .withIndex("byLicitacionAndProveedor", (q) =>
              q
                .eq("licitacionId", l._id)
                .eq("proveedorVendorId", args.proveedorVendorId),
            )
            .unique(),
        ]);
        return {
          _id: l._id,
          title: l.title,
          body: l.body,
          deadline: l.deadline,
          publishedAt: l.publishedAt,
          isOpen: l.deadline == null || l.deadline > now,
          productoraName: productora?.name ?? "Productora",
          eventName: event?.name ?? "Evento",
          eventStartsAt: event?.startsAt,
          applied: application !== null,
          myApplicationStatus: application?.status ?? null,
        };
      }),
    );

    return mapped.toSorted(
      (a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0),
    );
  },
});

/** A logged-in proveedor postúlates itself (source "self"). */
export const applyAsProveedor = mutation({
  args: {
    proveedorVendorId: v.id("vendors"),
    licitacionId: v.id("licitaciones"),
    message: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const auth = await getAuthUser(ctx);
    if (auth === null) throw new Error("No autenticado");

    const membership = await getStaffMembership(
      ctx,
      auth.user._id,
      args.proveedorVendorId,
    );
    if (membership === null) throw new Error("No autorizado");

    const proveedor = await ctx.db.get(args.proveedorVendorId);
    if (proveedor === null) throw new Error("El proveedor no existe");
    if (proveedor.vendorType === "productora") {
      throw new Error("Las productoras no pueden postularse");
    }

    const licitacion = await ctx.db.get(args.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");

    // Parented proveedor → only its own productora. Independent → any.
    if (
      proveedor.parentVendorId != null &&
      proveedor.parentVendorId !== licitacion.productoraId
    ) {
      throw new Error("Solo puedes postularte a licitaciones de tu productora");
    }

    if (!isAcceptingApplications(licitacion)) {
      throw new Error("Esta licitación ya no acepta postulaciones");
    }

    const existing = await ctx.db
      .query("licitacionApplications")
      .withIndex("byLicitacionAndProveedor", (q) =>
        q
          .eq("licitacionId", args.licitacionId)
          .eq("proveedorVendorId", args.proveedorVendorId),
      )
      .unique();
    if (existing !== null) {
      throw new Error("Ya te postulaste a esta licitación");
    }

    await ctx.db.insert("licitacionApplications", {
      licitacionId: args.licitacionId,
      proveedorVendorId: args.proveedorVendorId,
      message: args.message?.trim() || undefined,
      status: "pending",
      source: "self",
      createdAt: Date.now(),
    });

    const productora = await ctx.db.get(licitacion.productoraId);
    if (productora !== null) {
      const event = await ctx.db.get(licitacion.eventId);
      await notifyProductoraNewApplication(ctx, {
        productora,
        licitacionId: licitacion._id,
        licTitle: licitacion.title ?? event?.name ?? "tu licitación",
        applicantLabel: proveedor.name,
      });
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Convert a public lead into a proveedor (used by proveedores.convertApplicationToProveedor)
// ---------------------------------------------------------------------------

/** Validate + extract the data needed to create a proveedor from a public lead. */
export const applicationConversionInfo = internalQuery({
  args: { applicationId: v.id("licitacionApplications") },
  returns: v.object({
    productoraId: v.id("vendors"),
    name: v.string(),
    email: v.string(),
    responsibleName: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    const app = await ctx.db.get(args.applicationId);
    if (app === null) throw new Error("La postulación no existe");
    if (app.proveedorVendorId != null) {
      throw new Error("Esta postulación ya está vinculada a un proveedor");
    }
    const email = app.contactEmail?.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      throw new Error("La postulación no tiene un email válido");
    }

    const licitacion = await ctx.db.get(app.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    await requirePermission(ctx, licitacion.productoraId, "proveedores.manage");

    const name =
      app.companyName?.trim() || app.contactName?.trim() || "Proveedor";

    return {
      productoraId: licitacion.productoraId,
      name,
      email,
      responsibleName: app.contactName?.trim() || undefined,
    };
  },
});

/** Link a postulación to the proveedor vendor created from it. */
export const linkApplicationToProveedor = internalMutation({
  args: {
    applicationId: v.id("licitacionApplications"),
    proveedorVendorId: v.id("vendors"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const app = await ctx.db.get(args.applicationId);
    if (app === null) throw new Error("La postulación no existe");
    const licitacion = await ctx.db.get(app.licitacionId);
    if (licitacion === null) throw new Error("La licitación no existe");
    await requirePermission(ctx, licitacion.productoraId, "proveedores.manage");

    await ctx.db.patch(args.applicationId, {
      proveedorVendorId: args.proveedorVendorId,
    });
    return null;
  },
});
