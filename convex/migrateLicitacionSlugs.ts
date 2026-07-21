import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { buildLicitacionSlug } from "./licitacionSlug";

/**
 * One-shot migration: backfill slug on published/closed licitaciones.
 *
 * Run manually via:
 *   npx convex run migrateLicitacionSlugs:run '{}'
 *
 * Idempotent — safe to run multiple times.
 */
export const run = internalMutation({
  args: {},
  returns: v.object({ updated: v.number() }),
  handler: async (ctx) => {
    const rows = await ctx.db.query("licitaciones").collect();
    let updated = 0;

    for (const lic of rows) {
      if (lic.slug != null && lic.slug !== "") continue;
      if (lic.status === "draft") continue;

      const event = await ctx.db.get(lic.eventId);
      const slug = buildLicitacionSlug(
        lic.title,
        event?.name,
        lic._id,
      );
      await ctx.db.patch(lic._id, { slug });
      updated += 1;
    }

    return { updated };
  },
});
