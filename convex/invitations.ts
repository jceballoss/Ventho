import { query, action, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { requirePermission } from "./authHelpers";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CLERK_API = "https://api.clerk.com/v1";

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/**
 * List the people who can access a vendor: active staff members (joined with
 * their user record) plus pending email invitations. Requires "staff.manage".
 * Returns branchIds for each member (from branchStaff) and for each invitation.
 */
export const listVendorMembers = query({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.vendorId, "staff.manage");

    const staffRows = await ctx.db
      .query("staff")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();

    const members = await Promise.all(
      staffRows.map(async (s) => {
        const user = await ctx.db.get(s.userId);
        const assignments = await ctx.db
          .query("branchStaff")
          .withIndex("byStaff", (q) => q.eq("staffId", s._id))
          .collect();
        return {
          staffId: s._id,
          userId: s.userId,
          name: user?.name ?? "Sin nombre",
          email: user?.email ?? "",
          imageUrl: user?.imageUrl,
          role: s.role,
          joinedAt: s.acceptedAt ?? s._creationTime,
          branchIds: assignments.map((a) => a.branchId),
        };
      }),
    );

    const invitationRows = await ctx.db
      .query("invitations")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();

    const invitations = invitationRows
      .filter((i) => i.status === "pending")
      .map((i) => ({
        invitationId: i._id,
        name: i.name,
        email: i.email,
        role: i.role,
        createdAt: i.createdAt,
        branchIds: i.branchIds ?? [],
      }));

    return { members, invitations };
  },
});

// ---------------------------------------------------------------------------
// Internal mutations (called from actions / webhook)
// ---------------------------------------------------------------------------

/**
 * Validate the invite, dedup it, and either:
 * - add an existing Ventho user directly to the vendor staff (no email), or
 * - reserve a pending invitation row for a brand-new email.
 *
 * When branchIds is provided and role is not "owner", creates branchStaff rows
 * for each branch (for existing users) or stores them on the invitation (for
 * new emails, applied when they accept via the webhook).
 *
 * Runs as a transaction so dedup is race-safe. Auth + permission are checked
 * here because actions have no DB access.
 */
export const reserveInvite = internalMutation({
  args: {
    vendorId: v.id("vendors"),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.string(),
    branchIds: v.optional(v.array(v.id("branches"))),
  },
  returns: v.union(
    v.object({ kind: v.literal("added_existing") }),
    v.object({ kind: v.literal("pending"), invitationId: v.id("invitations") }),
  ),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.vendorId, "staff.manage");
    const email = normalizeEmail(args.email);

    // Does this email already belong to a Ventho user?
    const existingUser = await ctx.db
      .query("users")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .first();

    if (existingUser !== null) {
      const existingStaff = await ctx.db
        .query("staff")
        .withIndex("byUserAndVendor", (q) =>
          q.eq("userId", existingUser._id).eq("vendorId", args.vendorId),
        )
        .unique();

      if (existingStaff !== null) {
        throw new Error("Esta persona ya es miembro del negocio");
      }

      const staffId = await ctx.db.insert("staff", {
        userId: existingUser._id,
        vendorId: args.vendorId,
        role: args.role,
        invitedBy: user._id,
        acceptedAt: Date.now(),
      });

      // Create branchStaff assignments (skip for owner — owners see all branches)
      if (args.role !== "owner" && args.branchIds && args.branchIds.length > 0) {
        for (const branchId of args.branchIds) {
          await ctx.db.insert("branchStaff", {
            staffId,
            branchId,
            assignedBy: user._id,
            assignedAt: Date.now(),
          });
        }
      }

      return { kind: "added_existing" as const };
    }

    // Brand-new email: dedup against pending invitations for this vendor.
    const existingInvite = await ctx.db
      .query("invitations")
      .withIndex("byVendorAndEmail", (q) =>
        q.eq("vendorId", args.vendorId).eq("email", email),
      )
      .collect();

    if (existingInvite.some((i) => i.status === "pending")) {
      throw new Error("Ya hay una invitación pendiente para este correo");
    }

    const invitationId = await ctx.db.insert("invitations", {
      vendorId: args.vendorId,
      email,
      name: args.name?.trim() || undefined,
      role: args.role,
      branchIds: args.branchIds,
      status: "pending",
      invitedBy: user._id,
      createdAt: Date.now(),
    });

    return { kind: "pending" as const, invitationId };
  },
});

/** Attach the Clerk invitation id after the email was sent. */
export const attachClerkInvitationId = internalMutation({
  args: {
    invitationId: v.id("invitations"),
    clerkInvitationId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.invitationId, {
      clerkInvitationId: args.clerkInvitationId,
    });
    return null;
  },
});

/** Hard-delete an invitation row (rollback or revoke). */
export const deleteInvite = internalMutation({
  args: { invitationId: v.id("invitations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.delete(args.invitationId);
    return null;
  },
});

/**
 * Permission gate for revoking. Returns the Clerk invitation id (if any) so
 * the action can revoke it upstream before deleting the local row.
 */
export const assertRevokable = internalMutation({
  args: { invitationId: v.id("invitations") },
  returns: v.object({ clerkInvitationId: v.union(v.string(), v.null()) }),
  handler: async (ctx, args) => {
    const invite = await ctx.db.get(args.invitationId);
    if (invite === null) throw new Error("La invitación no existe");
    await requirePermission(ctx, invite.vendorId, "staff.manage");
    return { clerkInvitationId: invite.clerkInvitationId ?? null };
  },
});

/**
 * Called from the Clerk webhook on user.created: for every pending invitation
 * matching this email, create the staff membership and mark it accepted.
 * Also creates branchStaff rows from invitation.branchIds (skip for owner role).
 * Idempotent — skips memberships that already exist.
 */
export const applyPendingInvitations = internalMutation({
  args: {
    email: v.string(),
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    if (email === "") return null;

    const pending = await ctx.db
      .query("invitations")
      .withIndex("byEmail", (q) => q.eq("email", email))
      .collect();

    for (const invite of pending) {
      if (invite.status !== "pending") continue;

      const existingStaff = await ctx.db
        .query("staff")
        .withIndex("byUserAndVendor", (q) =>
          q.eq("userId", args.userId).eq("vendorId", invite.vendorId),
        )
        .unique();

      let staffId: Id<"staff">;
      if (existingStaff === null) {
        staffId = await ctx.db.insert("staff", {
          userId: args.userId,
          vendorId: invite.vendorId,
          role: invite.role,
          invitedBy: invite.invitedBy,
          acceptedAt: Date.now(),
        });
      } else {
        staffId = existingStaff._id;
      }

      // Create branchStaff assignments from invitation (skip for owner role)
      if (invite.role !== "owner" && invite.branchIds && invite.branchIds.length > 0) {
        for (const branchId of invite.branchIds) {
          const existing = await ctx.db
            .query("branchStaff")
            .withIndex("byStaffAndBranch", (q) =>
              q.eq("staffId", staffId).eq("branchId", branchId),
            )
            .unique();
          if (existing === null) {
            await ctx.db.insert("branchStaff", {
              staffId,
              branchId,
              assignedAt: Date.now(),
            });
          }
        }
      }

      await ctx.db.patch(invite._id, {
        status: "accepted",
        acceptedAt: Date.now(),
      });
    }

    return null;
  },
});

// ---------------------------------------------------------------------------
// Actions (talk to Clerk Backend API)
// ---------------------------------------------------------------------------

/**
 * Invite a person to a vendor by email + role.
 * - Existing Ventho user → added to staff immediately (no email).
 * - New email → Clerk sends an invitation email; staff is created when they
 *   accept and sign up (handled by the webhook).
 *
 * Requires "staff.manage" (enforced inside reserveInvite).
 * When branchIds is provided, those branches are assigned to the new member
 * (ignored for owner role).
 */
export const inviteUser = action({
  args: {
    vendorId: v.id("vendors"),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.string(),
    branchIds: v.optional(v.array(v.id("branches"))),
  },
  returns: v.object({
    status: v.union(v.literal("added"), v.literal("invited")),
  }),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    if (!EMAIL_RE.test(email)) {
      throw new Error("El correo no tiene un formato válido");
    }

    const reservation: { kind: "added_existing" } | { kind: "pending"; invitationId: Id<"invitations"> } =
      await ctx.runMutation(internal.invitations.reserveInvite, {
        vendorId: args.vendorId,
        email,
        name: args.name,
        role: args.role,
        branchIds: args.branchIds,
      });

    if (reservation.kind === "added_existing") {
      return { status: "added" as const };
    }

    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) {
      // Roll back the reserved row so the user can retry once configured.
      await ctx.runMutation(internal.invitations.deleteInvite, {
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
      public_metadata: {
        vendorId: args.vendorId,
        role: args.role,
      },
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
      await ctx.runMutation(internal.invitations.deleteInvite, {
        invitationId: reservation.invitationId,
      });
      throw new Error(
        `No se pudo contactar a Clerk: ${err instanceof Error ? err.message : "error desconocido"}`,
      );
    }

    if (!res.ok) {
      await ctx.runMutation(internal.invitations.deleteInvite, {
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

    return { status: "invited" as const };
  },
});

/**
 * Revoke a pending invitation: revoke it in Clerk (best-effort) then delete
 * the local row. Requires "staff.manage".
 */
export const revokeInvitation = action({
  args: { invitationId: v.id("invitations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { clerkInvitationId }: { clerkInvitationId: string | null } =
      await ctx.runMutation(internal.invitations.assertRevokable, {
        invitationId: args.invitationId,
      });

    const secretKey = process.env.CLERK_SECRET_KEY;
    if (clerkInvitationId && secretKey) {
      try {
        await fetch(`${CLERK_API}/invitations/${clerkInvitationId}/revoke`, {
          method: "POST",
          headers: { Authorization: `Bearer ${secretKey}` },
        });
      } catch {
        // Best-effort: still remove the local row so it won't be applied.
      }
    }

    await ctx.runMutation(internal.invitations.deleteInvite, {
      invitationId: args.invitationId,
    });
    return null;
  },
});
