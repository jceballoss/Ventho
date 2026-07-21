import { internalMutation } from "./_generated/server";

/**
 * One-shot migration: converts legacy users.role data to the new staff + isPlatformAdmin model.
 *
 * Run manually via Convex dashboard or:
 *   npx convex run migrateStaff:run '{}'
 *
 * Idempotent — safe to run multiple times.
 *
 * Steps:
 *  1. For every vendor, create a staff record for its owner (role: "owner").
 *  2. For every user with role === "admin", set isPlatformAdmin: true.
 *  3. Remove the legacy `role` field from all user documents (Convex rejects extra fields).
 *
 * NOTE: `role` was removed from the schema, but may still exist in stored
 * documents. We cast the document to read it — this is safe for a migration.
 */

type LegacyUserDoc = {
  _id: import("./_generated/dataModel").Id<"users">;
  _creationTime: number;
  name: string;
  email: string;
  externalId: string;
  isPlatformAdmin?: boolean;
  imageUrl?: string;
  phone?: string;
  /** @deprecated — removed from schema, may still exist in stored documents */
  role?: "customer" | "provider" | "admin";
};
export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    let staffCreated = 0;
    let adminsUpdated = 0;

    // ── Step 1: Migrate vendor owners → staff records ──
    const vendors = await ctx.db.query("vendors").collect();

    for (const vendor of vendors) {
      // Idempotent: check if a staff record already exists for this user+vendor
      const existing = await ctx.db
        .query("staff")
        .withIndex("byUserAndVendor", (q) =>
          q.eq("userId", vendor.ownerId).eq("vendorId", vendor._id),
        )
        .unique();

      if (existing === null) {
        await ctx.db.insert("staff", {
          userId: vendor.ownerId,
          vendorId: vendor._id,
          role: "owner",
          acceptedAt: Date.now(),
        });
        staffCreated++;
      }
    }

    // ── Step 2: Migrate admin users → isPlatformAdmin ──
    const users = await ctx.db.query("users").collect();

    for (const user of users) {
      const legacy = user as unknown as LegacyUserDoc;
      if (legacy.role === "admin" && !user.isPlatformAdmin) {
        await ctx.db.patch(user._id, { isPlatformAdmin: true });
        adminsUpdated++;
      }
    }

    // ── Step 3: Remove legacy `role` field from all users ──
    // Convex rejects documents with fields not in the schema validator.
    // `role` was removed from the schema, so we must strip it from stored docs.
    let rolesCleaned = 0;

    for (const user of users) {
      const legacy = user as unknown as LegacyUserDoc;
      if (legacy.role !== undefined) {
        // Convex patch with `undefined` removes the field
        // Cast needed: `role` was removed from schema but still exists in stored docs.
        // Patching with `undefined` removes the field from the document.
        await (ctx.db.patch as (id: import("./_generated/dataModel").Id<"users">, patch: Record<string, unknown>) => Promise<void>)(user._id, { role: undefined });
        rolesCleaned++;
      }
    }

    console.log(`Migration complete: ${staffCreated} staff records created, ${adminsUpdated} admins updated, ${rolesCleaned} role fields cleaned.`);
    return { staffCreated, adminsUpdated, rolesCleaned };
  },
});
