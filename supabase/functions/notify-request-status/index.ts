import { requireInternal } from '../_shared/internalAuth.ts';
import { leerEmpresa, escapeHtml as escEmpresa } from '../_shared/empresa.ts';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { employee_id, request_type, status, details, reject_reason, approval_comment } = await req.json();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendKey = Deno.env.get("RESEND_API_KEY");

    if (!resendKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    const empresa = await leerEmpresa(supabase);
    if (!empresa.remitente) throw new Error('Configura el correo remitente en la ficha de la empresa (o MAIL_FROM)');

    // Get employee email
    const { data: emp } = await supabase
      .from("employees")
      .select("nombre, apellido, email")
      .eq("id", employee_id)
      .single();

    if (!emp?.email) {
      console.log("Employee has no email, skipping notification");
      return new Response(
        JSON.stringify({ message: "Employee has no email configured" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const employeeName = `${emp.nombre} ${emp.apellido || ""}`.trim();
    const isApproved = status === "aprobado";
    const statusLabel = isApproved ? "Aprobada" : "Rechazada";
    const statusColor = isApproved ? "#16a34a" : "#dc2626";
    const statusEmoji = isApproved ? "✅" : "❌";

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #2d1810; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
          <h1 style="color: #f5e6d3; margin: 0; font-size: 20px;">${statusEmoji} Solicitud ${statusLabel}</h1>
        </div>
        <div style="background: #ffffff; padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
          <p style="color: #374151; font-size: 16px; margin: 0 0 16px;">
            Hola <strong>${employeeName}</strong>, tu solicitud ha sido actualizada:
          </p>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <tr>
              <td style="padding: 8px 12px; background: #f9fafb; font-weight: 600; color: #374151; border: 1px solid #e5e7eb; width: 140px;">Tipo</td>
              <td style="padding: 8px 12px; border: 1px solid #e5e7eb; color: #111827;">${request_type || "—"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; background: #f9fafb; font-weight: 600; color: #374151; border: 1px solid #e5e7eb;">Estado</td>
              <td style="padding: 8px 12px; border: 1px solid #e5e7eb; color: ${statusColor}; font-weight: 700;">${statusLabel}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; background: #f9fafb; font-weight: 600; color: #374151; border: 1px solid #e5e7eb;">Detalles</td>
              <td style="padding: 8px 12px; border: 1px solid #e5e7eb; color: #111827;">${details || "—"}</td>
            </tr>
            ${!isApproved && reject_reason ? `
            <tr>
              <td style="padding: 8px 12px; background: #fef2f2; font-weight: 600; color: #991b1b; border: 1px solid #e5e7eb;">Motivo de rechazo</td>
              <td style="padding: 8px 12px; border: 1px solid #e5e7eb; color: #991b1b;">${reject_reason}</td>
            </tr>` : ""}
            ${isApproved && approval_comment ? `
            <tr>
              <td style="padding: 8px 12px; background: #ecfdf5; font-weight: 600; color: #065f46; border: 1px solid #e5e7eb;">Nota</td>
              <td style="padding: 8px 12px; border: 1px solid #e5e7eb; color: #065f46;">${approval_comment}</td>
            </tr>` : ""}
          </table>
          <div style="text-align: center;">
            <a href="${empresa.urlApp}/portal" style="display: inline-block; background: ${empresa.color}; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">
              Ver en Mi Portal
            </a>
          </div>
        </div>
        <p style="text-align: center; color: #9ca3af; font-size: 12px; margin-top: 16px;">
          ${escEmpresa(empresa.nombre)} — Sistema de Nómina
        </p>
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: empresa.remitente,
        to: [emp.email],
        subject: `Tu solicitud de ${request_type} fue ${statusLabel.toLowerCase()}`,
        html,
      }),
    });

    const result = await res.json();

    if (!res.ok) {
      console.error("Resend error:", result);
      return new Response(JSON.stringify({ error: result }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, id: result.id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Error inesperado' }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
