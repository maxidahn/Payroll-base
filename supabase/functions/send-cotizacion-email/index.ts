import { requireInternal } from '../_shared/internalAuth.ts';
import { leerEmpresa, escapeHtml as escEmpresa } from '../_shared/empresa.ts';
import { registeredRecipient } from '../_shared/registeredRecipient.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const denied = await requireInternal(req, true);
  if (denied) return denied;

  try {
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY no configurado');

    const { cotizacionId, to, subject, message, pdfBase64, folio } = await req.json();
    if (!cotizacionId || !pdfBase64 || !folio) throw new Error('Faltan parámetros');

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const { data: roles, error: rolesError } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
    const privileged = !rolesError && roles?.some((r) => r.role === 'admin' || r.role === 'hr');
    const { data: employee } = await supabase.from('employees').select('id').eq('auth_user_id', user.id).eq('activo', true).eq('portal_blocked', false).eq('puede_generar_cotizaciones', true).maybeSingle();
    if (!privileged && (!roles?.some((r) => r.role === 'employee') || !employee)) return new Response(JSON.stringify({ error: 'No tienes permiso para enviar cotizaciones' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    // Bind the quote to the verified caller before any email or status mutation.
    let quoteQuery = supabase.from('cotizaciones').select('id, created_by, cotizacion_clientes(contacto_email)').eq('id', cotizacionId);
    if (!privileged) quoteQuery = quoteQuery.eq('created_by', user.id);
    const { data: quote, error: quoteError } = await quoteQuery.maybeSingle();
    if (quoteError || !quote) return new Response(JSON.stringify({ error: 'Cotización no disponible' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const client = Array.isArray(quote.cotizacion_clientes) ? quote.cotizacion_clientes[0] : quote.cotizacion_clientes;
    const recipient = registeredRecipient(client?.contacto_email, to);

    const empresa = await leerEmpresa(supabase);
    if (!empresa.remitente) throw new Error('Configura el correo remitente en la ficha de la empresa (o MAIL_FROM)');
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#333;line-height:1.6;">
      ${(message || '').replace(/\n/g, '<br/>')}
      <p style="margin-top:24px;color:#666;font-size:12px;">${escEmpresa(empresa.nombre)}</p>
    </div>`;

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: empresa.remitente,
        to: [recipient],
        subject: subject || `Cotización ${folio}`,
        html,
        attachments: [{ filename: `${folio}.pdf`, content: pdfBase64 }],
      }),
    });

    const result = await resp.json();
    console.log('Resend response', resp.status, result);
    if (!resp.ok) throw new Error(result?.message || 'Error Resend');

    {
      let updateQuery = supabase
        .from('cotizaciones')
        .update({ estado: 'enviada' })
        .eq('id', quote.id);
      if (!privileged) updateQuery = updateQuery.eq('created_by', user.id);
      const { error: updErr } = await updateQuery;
      if (updErr) console.error('Update cotizacion error', updErr);
    }

    return new Response(JSON.stringify({ ok: true, id: result.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
