import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { requireInternal } from '../_shared/internalAuth.ts';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const Body = z.object({
  fileBase64: z.string().startsWith('data:').max(14_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
});

const str = { type: ['string', 'null'] };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['institucion', 'periodo_cubierto', 'folio', 'fecha_pago', 'total', 'conceptos'],
  properties: {
    institucion: { type: ['string', 'null'], enum: ['imss', 'gobierno', 'sat', null] },
    periodo_cubierto: str, folio: str, fecha_pago: str,
    total: { type: ['number', 'null'] },
    conceptos: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['concepto', 'monto'], properties: { concepto: { type: 'string' }, monto: { type: 'number' } } },
    },
  },
};

const PROMPT = `Lee este comprobante de pago de obligaciones patronales en México. Extrae SOLO datos visibles; si un dato no se lee, usa null. Responde en JSON.
- institucion: "imss" si es pago de cuotas obrero-patronales (IMSS, SUA, SIPARE, RCV, INFONAVIT); "sat" si es un pago federal al SAT (ISR, retenciones por salarios, declaración o línea de captura del SAT); "gobierno" si es un impuesto estatal o local (impuesto sobre nóminas, tesorería o secretaría de finanzas del estado).
- periodo_cubierto: mes o bimestre que cubre el pago, como texto breve (ej. "Noviembre 2026" o "Bimestre 6 2026").
- folio: folio, número de operación o línea de captura.
- fecha_pago: fecha en que se realizó el pago, formato YYYY-MM-DD.
- total: importe total pagado, número en pesos.
- conceptos: desglose del importe SOLO si el comprobante lo separa (ej. "Cuotas IMSS", "Retiro, cesantía y vejez", "INFONAVIT", "ISR retenciones por salarios", "Impuesto sobre nóminas", "Recargos", "Actualización"). Cada monto en pesos. Si no hay desglose, lista vacía.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Solo administradores y RR. HH.
  const denied = await requireInternal(req);
  if (denied) return denied;
  const parsedBody = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsedBody.success) return json({ error: 'Sube una foto (JPG/PNG) o un PDF de hasta 10 MB' }, 400);
  const { fileBase64, mimeType } = parsedBody.data;
  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  if (!apiKey) return json({ error: 'Servicio de lectura no configurado' }, 500);
  try {
    const part = mimeType === 'application/pdf'
      ? { type: 'input_file', filename: 'comprobante.pdf', file_data: fileBase64 }
      : { type: 'input_image', image_url: fileBase64, detail: 'auto' };
    const ai = await fetch('https://ai.gateway.lovable.dev/v1/responses', {
      method: 'POST',
      headers: { 'Lovable-API-Key': apiKey, Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Lovable-AIG-SDK': 'fetch' },
      body: JSON.stringify({
        model: 'openai/gpt-6-astra', stream: true, store: false,
        reasoning: { effort: 'low' },
        input: [{ role: 'user', content: [{ type: 'input_text', text: PROMPT }, part] }],
        text: { format: { type: 'json_schema', name: 'pago_patronal', strict: true, schema: SCHEMA } },
      }),
    });
    if (!ai.ok || !ai.body) {
      const t = await ai.text(); console.error('AI error', ai.status, t);
      const msg = ai.status === 429 ? 'Demasiadas solicitudes, intenta en un momento' : ai.status === 402 ? 'Créditos de IA agotados' : 'No se pudo leer el comprobante';
      return json({ error: msg }, ai.status === 429 || ai.status === 402 || ai.status === 403 ? ai.status : 502);
    }
    const reader = ai.body.getReader(); const dec = new TextDecoder(); let buf = ''; let out = '';
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop() || '';
      for (const l of lines) {
        if (!l.startsWith('data:')) continue;
        try { const ev = JSON.parse(l.slice(5).trim()); if (ev.type === 'response.output_text.delta') out += ev.delta || ''; } catch { /* ignore */ }
      }
    }
    try { return json(JSON.parse(out)); } catch { return json({ error: 'No se pudo leer el comprobante' }, 502); }
  } catch (e) {
    console.error('parse-employer-payment', e);
    return json({ error: 'Error inesperado' }, 500);
  }
});
