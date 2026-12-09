import { requireInternal } from '../_shared/internalAuth.ts';
import { leerEmpresa, escapeHtml as escEmpresa } from '../_shared/empresa.ts';
import { registeredRecipient } from '../_shared/registeredRecipient.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY no configurado');

    const { liquidacionId, to, subject, message } = await req.json();
    if (!liquidacionId) throw new Error('Faltan parámetros');

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: liq, error: liqErr } = await supabase
      .from('liquidaciones')
      .select('id, tipo, pdf_url, total_liquidacion, fecha_liquidacion, employees(nombre, apellido, email)')
      .eq('id', liquidacionId)
      .maybeSingle();
    if (liqErr) throw liqErr;
    if (!liq) throw new Error('Liquidación no encontrada');
    const emp = Array.isArray(liq.employees) ? liq.employees[0] : liq.employees;
    const recipient = registeredRecipient(emp?.email, to);
    if (!liq.pdf_url) throw new Error('Esta liquidación no tiene PDF guardado. Reimprime y guarda primero, o contacta al administrador.');

    // Download PDF from storage
    const { data: fileData, error: dlErr } = await supabase.storage
      .from('liquidaciones')
      .download(liq.pdf_url);
    if (dlErr) throw dlErr;

    const buf = new Uint8Array(await fileData.arrayBuffer());
    let binary = '';
    for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
    const pdfBase64 = btoa(binary);

    const nombreCompleto = `${emp?.nombre || ''} ${emp?.apellido || ''}`.trim();
    const tipoLabel = liq.tipo === 'renuncia' ? 'Finiquito' : 'Liquidación';
    const filename = `${tipoLabel}_${nombreCompleto.replace(/\s+/g, '_')}_${liq.fecha_liquidacion}.pdf`;
    const finalSubject = subject || `${tipoLabel} — ${nombreCompleto}`;

    const empresa = await leerEmpresa(supabase);
    if (!empresa.remitente) throw new Error('Configura el correo remitente en la ficha de la empresa (o MAIL_FROM)');
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#333;line-height:1.6;">
      ${(message || `Hola,<br/><br/>Adjuntamos el documento de ${tipoLabel.toLowerCase()} correspondiente. Cualquier duda, respondemos a este correo.`).replace(/\n/g, '<br/>')}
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
        subject: finalSubject,
        html,
        attachments: [{ filename, content: pdfBase64 }],
      }),
    });

    const result = await resp.json();
    console.log('Resend response', resp.status, result);
    if (!resp.ok) throw new Error(result?.message || 'Error Resend');

    return new Response(JSON.stringify({ ok: true, id: result.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    console.error('send-liquidacion-email error', e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
