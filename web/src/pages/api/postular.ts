import type { APIRoute } from "astro";
import { api, getConvexClient } from "../../lib/convex";

function redirectTo(slug: string, params: Record<string, string>) {
  const search = new URLSearchParams(params);
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/licitaciones/${slug}?${search.toString()}#postular`,
    },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const form = await request.formData();

  const slug = String(form.get("slug") ?? "").trim();
  const contactName = String(form.get("contactName") ?? "").trim();
  const contactEmail = String(form.get("contactEmail") ?? "").trim();
  const contactPhone = String(form.get("contactPhone") ?? "").trim();
  const companyName = String(form.get("companyName") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  const website = String(form.get("website") ?? "").trim();

  if (!slug) {
    return new Response("Missing slug", { status: 400 });
  }

  try {
    const convex = getConvexClient();
    await convex.mutation(api.licitaciones.applyPublic, {
      slug,
      contactName,
      contactEmail,
      contactPhone: contactPhone || undefined,
      companyName: companyName || undefined,
      message: message || undefined,
      website: website || undefined,
    });

    return redirectTo(slug, { success: "1" });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo enviar la postulación";
    return redirectTo(slug, { error: message });
  }
};
