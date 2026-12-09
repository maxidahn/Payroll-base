import { requireInternal } from '../_shared/internalAuth.ts';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const SYSTEM_PROMPT = `Eres un lector de tickets de compra de insumos en México.
Extrae ÚNICAMENTE datos visibles en la imagen y devuelve JSON válido con esta forma exacta:
{"proveedor":"string","numero_ticket":"string","fecha":"YYYY-MM-DD","items":[{"descripcion":"string","cantidad":number,"importe":number,"contenido":number|null,"unidad":"g"|"kg"|"ml"|"L"|"pza"|null}],"total":number}
Reglas:
- "proveedor": nombre comercial del negocio que emite el ticket. Si no se lee, "".
- "numero_ticket": folio, número de ticket, nota o transacción impreso (solo el identificador). Si no se lee, "".
- "fecha": fecha impresa del ticket en formato YYYY-MM-DD. Si no se lee, null.
- "items": cada línea de producto con su importe total de línea en pesos (número, sin símbolos).
- "contenido" y "unidad": contenido de UNA unidad comprada según la descripción (peso, volumen o piezas por empaque). Ejemplos: "AZUCAR REFINADA C/25 KG" → contenido 25, unidad "kg"; "LECHE 1LT" → 1, "L"; "CREMA 250 ML" → 250, "ml"; "HUEVO C/30 PZ" → 30, "pza"; "QUESO 500G" → 500, "g". Normaliza Lts/lt/litro→"L", kilo/kgs→"kg", gr/grs→"g", pz/pzas/piezas→"pza". Si la descripción no indica contenido, null en ambos. "cantidad" es cuántos empaques se compraron, no el contenido.
- Cupones/descuentos (ej. Costco imprime debajo del artículo una línea de cupón o "INSTANT SAVINGS" con importe negativo o con "-"): inclúyelos como item con "es_descuento": true e "importe" NEGATIVO, justo en su posición (debajo del artículo al que aplican). No son insumos.
- "total": total final pagado (número).
- No inventes datos. No agregues texto fuera del JSON.`;

Deno.serve(async (req) => {
  const denied = await requireInternal(req,true,true);
  if (denied) return denied;
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Validación de sesión en código (verify_jwt = false)
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: serviceKey },
    });
    if (!userRes.ok) {
      return new Response(JSON.stringify({ error: 'Sesión inválida' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    const imageBase64: string | undefined = body?.imageBase64;
    if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.length > 12_000_000) {
      return new Response(JSON.stringify({ error: 'Imagen inválida' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const apiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'Servicio de lectura no configurado' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-3.7-flash',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extrae los datos de este ticket.' },
              { type: 'image_url', image_url: { url: imageBase64 } },
            ],
          },
        ],
      }),
    });

    if (aiRes.status === 429) {
      return new Response(JSON.stringify({ error: 'Demasiadas solicitudes, intenta en un momento' }), {
        status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (aiRes.status === 402) {
      return new Response(JSON.stringify({ error: 'Créditos de IA agotados' }), {
        status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!aiRes.ok) {
      const t = await aiRes.text();
      console.error('AI error', aiRes.status, t);
      return new Response(JSON.stringify({ error: 'No se pudo leer el ticket' }), {
        status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiJson = await aiRes.json();
    const raw: string = aiJson?.choices?.[0]?.message?.content ?? '';
    const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();

    let parsed: any = null;
    try {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      parsed = JSON.parse(start >= 0 ? cleaned.slice(start, end + 1) : cleaned);
    } catch (_e) {
      parsed = null;
    }

    const num = (v: unknown) => {
      const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
      return Number.isFinite(n) ? n : 0;
    };
    const normContent = (c: unknown, u: unknown) => {
      const n = num(c);
      const raw = String(u ?? '').trim().toLowerCase();
      const unidad = ['l','lt','lts','litro','litros'].includes(raw) ? 'L' : ['ml','mililitros'].includes(raw) ? 'ml'
        : ['kg','kgs','kilo','kilos'].includes(raw) ? 'kg' : ['g','gr','grs','gramos'].includes(raw) ? 'g'
        : ['pza','pz','pzas','pzs','pieza','piezas'].includes(raw) ? 'pza' : null;
      return n > 0 && unidad ? { contenido: n, unidad } : { contenido: null, unidad: null };
    };
    const fecha = typeof parsed?.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.fecha)
      ? parsed.fecha : null;

    const DISCOUNT_RE = /cup[oó]n|descuento|desc\.|instant\s*savings|ahorro|bonificaci[oó]n|\bTPD\b/i;
    const rawItems: any[] = Array.isArray(parsed?.items) ? parsed.items.slice(0, 100) : [];
    // Cupones: se restan al artículo inmediatamente superior y no se agregan como insumo
    const merged: any[] = [];
    for (const it of rawItems) {
      const imp = num(it?.importe);
      const isDiscount = it?.es_descuento === true || imp < 0 || DISCOUNT_RE.test(String(it?.descripcion ?? ''));
      if (isDiscount) {
        const prev = merged[merged.length - 1];
        if (prev) prev.importe = Math.max(0, Math.round((num(prev.importe) - Math.abs(imp)) * 100) / 100);
        continue;
      }
      merged.push({ ...it });
    }
    const items = merged.length
      ? merged.map((it: any) => ({
          descripcion: String(it?.descripcion ?? '').slice(0, 200),
          cantidad: num(it?.cantidad) || 1,
          importe: num(it?.importe),
          ...normContent(it?.contenido, it?.unidad),
        })).filter((it: any) => it.descripcion)
      : [];

    return new Response(JSON.stringify({
      proveedor: String(parsed?.proveedor ?? '').slice(0, 150),
      numero_ticket: String(parsed?.numero_ticket ?? '').trim().slice(0, 60),
      fecha,
      items,
      total: num(parsed?.total),
      raw_text: raw.slice(0, 5000),
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    console.error('parse-purchase-ticket error', error);
    return new Response(JSON.stringify({ error: 'Error inesperado' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
