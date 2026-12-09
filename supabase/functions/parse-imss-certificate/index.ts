import { requireInternal } from '../_shared/internalAuth.ts';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const str = { type: ['string', 'null'] };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['serie', 'folio', 'nss', 'nombre_asegurada', 'ramo', 'fecha_inicio', 'dias_autorizados', 'fecha_expedicion'],
  properties: { serie: str, folio: str, nss: str, nombre_asegurada: str, ramo: str, fecha_inicio: str, dias_autorizados: { type: ['integer', 'null'] }, fecha_expedicion: str },
};
const PROMPT = `Lee este certificado de incapacidad del IMSS (México). Extrae SOLO datos visibles; si un dato no se lee, usa null.
- serie: letras de la serie (ej. "MS"); folio: número del folio (ej. "667629").
- nss: número de seguridad social; nombre_asegurada: nombre completo.
- ramo: ramo de seguro tal como aparece (ej. "Maternidad", "Enfermedad general", "Riesgo de trabajo").
- fecha_inicio y fecha_expedicion en formato YYYY-MM-DD; dias_autorizados: número entero.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const denied = await requireInternal(req, true);
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const data: unknown = body?.fileBase64;
    const mime = String(body?.mimeType || '');
    if (typeof data !== 'string' || !data.startsWith('data:') || data.length > 14_000_000) return json({ error: 'Archivo inválido' }, 400);
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(mime)) return json({ error: 'Sube una foto (JPG/PNG) o un PDF' }, 400);
    const apiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!apiKey) return json({ error: 'Servicio de lectura no configurado' }, 500);
    const part = mime === 'application/pdf'
      ? { type: 'input_file', filename: 'certificado.pdf', file_data: data }
      : { type: 'input_image', image_url: data };
    const ai = await fetch('https://ai.gateway.lovable.dev/v1/responses', {
      method: 'POST',
      headers: { 'Lovable-API-Key': apiKey, Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Lovable-AIG-SDK': 'fetch' },
      body: JSON.stringify({
        model: 'openai/gpt-6-astra', stream: true, store: false,
        reasoning: { effort: 'low' },
        input: [{ role: 'user', content: [{ type: 'input_text', text: PROMPT }, part] }],
        text: { format: { type: 'json_schema', name: 'certificado_imss', strict: true, schema: SCHEMA } },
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
    let parsed: Record<string, unknown> = {};
    try { parsed = JSON.parse(out); } catch { return json({ error: 'No se pudo leer el comprobante' }, 502); }
    return json(parsed);
  } catch (e) {
    console.error('parse-imss-certificate', e);
    return json({ error: 'Error inesperado' }, 500);
  }
});
