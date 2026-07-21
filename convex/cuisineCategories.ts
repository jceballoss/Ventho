import { query, internalMutation } from "./_generated/server";

/**
 * Public list of active cuisine categories (rubros), sorted for display.
 * Feeds the vendor settings selector and the event landing filter.
 */
export const listActive = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("cuisineCategories").collect();
    return all
      .filter((c) => c.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => ({
        _id: c._id,
        name: c.name,
        slug: c.slug,
        iconKey: c.iconKey ?? null,
        sortOrder: c.sortOrder,
      }));
  },
});

// Starter taxonomy. iconKey maps to a curated lucide icon in `src/lib/rubros.ts`.
const DEFAULT_RUBROS: Array<{ name: string; slug: string; iconKey: string }> = [
  { name: "Hamburguesas", slug: "hamburguesas", iconKey: "beef" },
  { name: "Pizzas", slug: "pizzas", iconKey: "pizza" },
  { name: "Parrilla", slug: "parrilla", iconKey: "flame" },
  { name: "Bebidas", slug: "bebidas", iconKey: "cup-soda" },
  { name: "Postres y Helados", slug: "postres", iconKey: "ice-cream" },
  { name: "Sushi", slug: "sushi", iconKey: "fish" },
  { name: "Café y Panadería", slug: "cafe", iconKey: "coffee" },
  { name: "Sándwiches", slug: "sandwiches", iconKey: "sandwich" },
  { name: "Veggie", slug: "veggie", iconKey: "salad" },
  { name: "Otros", slug: "otros", iconKey: "utensils" },
];

/**
 * Idempotent seed of the starter rubros. Safe to re-run: inserts only the
 * slugs that don't exist yet. Run with `npx convex run cuisineCategories:seed`.
 */
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    let created = 0;
    for (let i = 0; i < DEFAULT_RUBROS.length; i++) {
      const r = DEFAULT_RUBROS[i];
      const existing = await ctx.db
        .query("cuisineCategories")
        .withIndex("bySlug", (q) => q.eq("slug", r.slug))
        .unique();
      if (existing !== null) continue;
      await ctx.db.insert("cuisineCategories", {
        name: r.name,
        slug: r.slug,
        iconKey: r.iconKey,
        sortOrder: (i + 1) * 10,
        active: true,
      });
      created++;
    }
    return { created };
  },
});
