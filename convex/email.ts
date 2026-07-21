import { internalMutation } from "./_generated/server";
import { components } from "./_generated/api";
import { v } from "convex/values";
import { Resend } from "@convex-dev/resend";

/**
 * Outbound transactional email via the Resend component.
 *
 * Setup (done outside the codebase):
 * - `npx convex env set RESEND_API_KEY re_xxx`
 * - Verify a sending domain in Resend, then set the from address:
 *   `npx convex env set RESEND_FROM "Ventho <postulaciones@tudominio.com>"`
 * - When ready for real delivery: `npx convex env set RESEND_TEST_MODE false`
 *
 * While RESEND_TEST_MODE is unset/true, Resend only delivers to its test
 * addresses (e.g. delivered@resend.dev) and the default from works without a
 * verified domain.
 */
export const resend = new Resend(components.resend, {
  testMode: process.env.RESEND_TEST_MODE !== "false",
});

const FROM = process.env.RESEND_FROM ?? "Ventho <onboarding@resend.dev>";

function layout(heading: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="es">
  <body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
    <div style="max-width:520px;margin:0 auto;padding:24px;">
      <div style="font-weight:700;font-size:18px;margin-bottom:16px;">Ventho</div>
      <div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;padding:24px;">
        <h1 style="margin:0 0 12px;font-size:18px;line-height:1.3;">${heading}</h1>
        ${bodyHtml}
      </div>
      <p style="color:#71717a;font-size:12px;margin-top:16px;">Este es un mensaje automático de Ventho. No respondas a este correo.</p>
    </div>
  </body>
</html>`;
}

const paragraph = (text: string) =>
  `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#3f3f46;">${text}</p>`;

export const sendApplicationReceived = internalMutation({
  args: {
    to: v.string(),
    applicantName: v.string(),
    licitacionTitle: v.string(),
    productoraName: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const html = layout(
      "Recibimos tu postulación",
      paragraph(`Hola ${args.applicantName},`) +
        paragraph(
          `Recibimos tu postulación a <strong>${args.licitacionTitle}</strong> de ${args.productoraName}.`,
        ) +
        paragraph("Te avisaremos por este medio cuando haya novedades."),
    );

    await resend.sendEmail(ctx, {
      from: FROM,
      to: args.to,
      subject: `Recibimos tu postulación a ${args.licitacionTitle}`,
      html,
    });
    return null;
  },
});

export const sendApplicationAccepted = internalMutation({
  args: {
    to: v.string(),
    applicantName: v.string(),
    licitacionTitle: v.string(),
    productoraName: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const html = layout(
      "¡Tu postulación fue aceptada!",
      paragraph(`Hola ${args.applicantName},`) +
        paragraph(
          `${args.productoraName} aceptó tu postulación a <strong>${args.licitacionTitle}</strong>.`,
        ) +
        paragraph("Se pondrán en contacto contigo para coordinar los próximos pasos."),
    );

    await resend.sendEmail(ctx, {
      from: FROM,
      to: args.to,
      subject: `Tu postulación a ${args.licitacionTitle} fue aceptada`,
      html,
    });
    return null;
  },
});

export const sendApplicationRejected = internalMutation({
  args: {
    to: v.string(),
    applicantName: v.string(),
    licitacionTitle: v.string(),
    productoraName: v.string(),
    reason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reasonHtml =
      args.reason != null && args.reason.trim() !== ""
        ? paragraph(`Motivo: ${args.reason}`)
        : "";

    const html = layout(
      "Novedades sobre tu postulación",
      paragraph(`Hola ${args.applicantName},`) +
        paragraph(
          `${args.productoraName} no avanzará con tu postulación a <strong>${args.licitacionTitle}</strong> en esta ocasión.`,
        ) +
        reasonHtml +
        paragraph("Gracias por tu interés. Te esperamos en próximas licitaciones."),
    );

    await resend.sendEmail(ctx, {
      from: FROM,
      to: args.to,
      subject: `Novedades sobre tu postulación a ${args.licitacionTitle}`,
      html,
    });
    return null;
  },
});
