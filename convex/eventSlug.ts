import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { slugifyText } from "./licitacionSlug";

/** Build a unique public slug for an event. */
export function buildEventSlug(
  name: string | undefined,
  eventId: Id<"events">,
): string {
  const base = slugifyText(name?.trim() || "") || "evento";
  const suffix = eventId.slice(-6);
  return `${base}-${suffix}`;
}

/** Resolve a public event by URL slug (index first, computed fallback). */
export async function resolveEventByPublicSlug(
  ctx: QueryCtx,
  slug: string,
): Promise<Doc<"events"> | null> {
  const trimmed = slug.trim();
  if (trimmed === "") return null;

  const byIndex = await ctx.db
    .query("events")
    .withIndex("bySlug", (q) => q.eq("slug", trimmed))
    .unique();
  if (byIndex !== null) return byIndex;

  // Fallback: events created before slug backfill have no stored slug.
  const allEvents = await ctx.db.query("events").collect();
  for (const event of allEvents) {
    const computed = buildEventSlug(event.name, event._id);
    if (computed === trimmed) return event;
  }

  return null;
}
