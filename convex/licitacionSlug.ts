import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

/** Normalize text into a URL-safe slug segment. */
export function slugifyText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Build a unique public slug for a licitación. */
export function buildLicitacionSlug(
  title: string | undefined,
  eventName: string | undefined,
  licitacionId: Id<"licitaciones">,
): string {
  const base =
    slugifyText(title?.trim() || "") ||
    slugifyText(eventName?.trim() || "") ||
    "licitacion";
  const suffix = licitacionId.slice(-6);
  return `${base}-${suffix}`;
}

/** Resolve a public licitación by URL slug (index first, computed fallback). */
export async function resolveLicitacionByPublicSlug(
  ctx: QueryCtx,
  slug: string,
): Promise<Doc<"licitaciones"> | null> {
  const trimmed = slug.trim();
  if (trimmed === "") return null;

  const byIndex = await ctx.db
    .query("licitaciones")
    .withIndex("bySlug", (q) => q.eq("slug", trimmed))
    .unique();
  if (byIndex !== null) return byIndex;

  // Fallback: licitaciones published before slug backfill have no stored slug.
  const [published, closed] = await Promise.all([
    ctx.db
      .query("licitaciones")
      .withIndex("byStatus", (q) => q.eq("status", "published"))
      .collect(),
    ctx.db
      .query("licitaciones")
      .withIndex("byStatus", (q) => q.eq("status", "closed"))
      .collect(),
  ]);

  for (const lic of [...published, ...closed]) {
    const event = await ctx.db.get(lic.eventId);
    const computed = buildLicitacionSlug(lic.title, event?.name, lic._id);
    if (computed === trimmed) return lic;
  }

  return null;
}
