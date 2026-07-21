import type { APIRoute } from "astro";
import { api, getConvexClient } from "../lib/convex";
import { siteUrl } from "../lib/format";

export const GET: APIRoute = async () => {
  const convex = getConvexClient();
  const licitaciones = await convex.query(api.licitaciones.listPublic, {});

  const urls = [
    { loc: siteUrl("/"), changefreq: "weekly", priority: "1.0" },
    { loc: siteUrl("/licitaciones"), changefreq: "hourly", priority: "0.9" },
    ...licitaciones.map((lic) => ({
      loc: siteUrl(`/licitaciones/${lic.slug}`),
      changefreq: "daily",
      priority: "0.8",
      lastmod: lic.publishedAt
        ? new Date(lic.publishedAt).toISOString()
        : undefined,
    })),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) => `  <url>
    <loc>${entry.loc}</loc>${entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : ""}
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
