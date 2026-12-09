import { requireInternal } from '../_shared/internalAuth.ts';
import { leerEmpresa } from '../_shared/empresa.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ConsolidatedLine {
  supplierName: string;
  itemName: string;
  unidad: string;
  total: number;
  desglose: { sucursal: string; empleado: string; cantidad: number }[];
}

const escapeHtml = (s: string) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

Deno.serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (!resendKey) {
      return new Response(JSON.stringify({ error: 'RESEND_API_KEY no configurado' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    const empresa = await leerEmpresa(supabase);
    if (!empresa.remitente) throw new Error('Configura el correo remitente en la ficha de la empresa (o MAIL_FROM)');

    // Auth: admin/HR
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const token = authHeader.replace('Bearer ', '');
    const {data:{user},error:authError}=await supabase.auth.getUser(token);
    if(authError||!user)throw new Error('Unauthorized');
    const userId = user.id;

    const { data: roles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId);
    const isAuthorized = (roles || []).some((r: any) => r.role === 'admin' || r.role === 'hr');
    if (!isAuthorized) {
      return new Response(JSON.stringify({ error: 'Permisos insuficientes' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { consolidationId } = await req.json();
    if (!consolidationId) {
      return new Response(JSON.stringify({ error: 'consolidationId requerido' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: consolidation, error: cErr } = await supabase
      .from('supply_consolidations')
      .select('*')
      .eq('id', consolidationId)
      .single();
    if (cErr || !consolidation) {
      return new Response(JSON.stringify({ error: 'Consolidado no encontrado' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const recipient = consolidation.recipient_email;
    if (!recipient) {
      return new Response(JSON.stringify({ error: 'Correo destino no configurado' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: orders } = await supabase
      .from('supply_orders')
      .select('id, sucursal, employees:employee_id(nombre, apellido)')
      .eq('consolidation_id', consolidationId);

    const orderIds = (orders || []).map((o: any) => o.id);
    const { data: items } = await supabase
      .from('supply_order_items')
      .select('order_id, supply_item_id, cantidad, unidad, supply_items:supply_item_id(nombre, supplier_id, suppliers:supplier_id(nombre))')
      .in('order_id', orderIds.length ? orderIds : ['00000000-0000-0000-0000-000000000000']);

    const orderMap = new Map<string, any>();
    (orders || []).forEach((o: any) => orderMap.set(o.id, o));

    const grouped: Record<string, ConsolidatedLine> = {};
    (items || []).forEach((it: any) => {
      const key = `${it.supply_item_id}__${it.unidad}`;
      if (!grouped[key]) {
        grouped[key] = {
          supplierName: it.supply_items?.suppliers?.nombre || 'Sin proveedor',
          itemName: it.supply_items?.nombre || 'Insumo',
          unidad: it.unidad,
          total: 0,
          desglose: [],
        };
      }
      const ord = orderMap.get(it.order_id);
      grouped[key].total += Number(it.cantidad);
      grouped[key].desglose.push({
        sucursal: ord?.sucursal || '—',
        empleado: ord ? `${ord.employees?.nombre || ''} ${ord.employees?.apellido || ''}`.trim() : '—',
        cantidad: Number(it.cantidad),
      });
    });

    const allLines = Object.values(grouped);

    // Sort: by supplier then by item name
    allLines.sort((a, b) => {
      const s = a.supplierName.localeCompare(b.supplierName);
      if (s !== 0) return s;
      return a.itemName.localeCompare(b.itemName);
    });

    // Group by sucursal for the breakdown section
    const bySucursal: Record<string, { itemName: string; unidad: string; cantidad: number; empleado: string }[]> = {};
    allLines.forEach((row) => {
      row.desglose.forEach((d) => {
        if (!bySucursal[d.sucursal]) bySucursal[d.sucursal] = [];
        bySucursal[d.sucursal].push({
          itemName: row.itemName,
          unidad: row.unidad,
          cantidad: d.cantidad,
          empleado: d.empleado,
        });
      });
    });

    const sucursalNames = Object.keys(bySucursal).sort();

    const fechaStr = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });

    // ========= HTML =========
    let html = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#333;max-width:760px;margin:0 auto;padding:20px;">`;
    html += `<h2 style="color:#0f766e;margin-bottom:4px;">Pedido consolidado de insumos</h2>`;
    html += `<p style="color:#666;margin-top:0;">Fecha: ${escapeHtml(fechaStr)}</p>`;

    // --- Section 1: Consolidated table (Proveedor | Insumo | Cantidad Total | Unidad) ---
    html += `<h3 style="background:#f1f5f9;padding:10px 14px;border-left:4px solid #0f766e;margin-top:28px;">1. Pedido consolidado</h3>`;
    html += `<table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px;">`;
    html += `<thead><tr style="background:#f8fafc;">
      <th style="text-align:left;padding:10px;border-bottom:2px solid #e5e7eb;">Proveedor</th>
      <th style="text-align:left;padding:10px;border-bottom:2px solid #e5e7eb;">Insumo</th>
      <th style="text-align:right;padding:10px;border-bottom:2px solid #e5e7eb;">Cantidad Total</th>
      <th style="text-align:left;padding:10px;border-bottom:2px solid #e5e7eb;">Unidad</th>
    </tr></thead><tbody>`;
    allLines.forEach((r) => {
      html += `<tr>
        <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;">${escapeHtml(r.supplierName)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;">${escapeHtml(r.itemName)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:bold;">${r.total}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #f1f5f9;">${escapeHtml(r.unidad)}</td>
      </tr>`;
    });
    html += `</tbody></table>`;

    // --- Section 2: Breakdown by sucursal (Insumo | Cantidad | Unidad | Empleado) ---
    html += `<h3 style="background:#f1f5f9;padding:10px 14px;border-left:4px solid #0f766e;margin-top:32px;">2. Desglose por sucursal</h3>`;
    sucursalNames.forEach((suc) => {
      html += `<h4 style="color:#0f766e;margin-top:20px;margin-bottom:6px;">${escapeHtml(suc)}</h4>`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:13px;">`;
      html += `<thead><tr style="background:#f8fafc;">
        <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Insumo</th>
        <th style="text-align:right;padding:8px;border-bottom:1px solid #e5e7eb;">Cantidad</th>
        <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Unidad</th>
        <th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;">Solicitado por</th>
      </tr></thead><tbody>`;
      bySucursal[suc].forEach((row) => {
        html += `<tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${escapeHtml(row.itemName)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:bold;">${row.cantidad}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${escapeHtml(row.unidad)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;color:#666;">${escapeHtml(row.empleado)}</td>
        </tr>`;
      });
      html += `</tbody></table>`;
    });

    html += `<p style="margin-top:32px;font-size:12px;color:#888;">Generado automáticamente desde el sistema de pedidos.</p>`;
    html += `</body></html>`;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: empresa.remitente,
        to: [recipient],
        subject: `Pedido consolidado de insumos - ${fechaStr}`,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      console.error('Resend error:', errText);
      return new Response(JSON.stringify({ error: 'Error al enviar email', detail: errText }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await supabase
      .from('supply_consolidations')
      .update({ estado: 'enviado', enviado_at: new Date().toISOString() })
      .eq('id', consolidationId);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('Error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Error interno' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
