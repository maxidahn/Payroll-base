import { readVacationHistory } from '../_shared/vacationHistory.ts';
import { leerEmpresa } from '../_shared/empresa.ts';
import { vacationBalance } from '../_shared/vacationBalance.ts';
import { requireInternal } from '../_shared/internalAuth.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const fmt = (v: number) =>
  `$${Math.round(v).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

Deno.serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    // Fecha actual en México (UTC-6)
    const mexNow = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const today = mexNow.toISOString().split('T')[0];

    // Empleados activos con contrato ya vencido
    const { data: employees, error: empErr } = await supabase
      .from('employees')
      .select('id, nombre, apellido, salario_mensual, salario_diario, bono_puntualidad, bono_productividad, fecha_ingreso, fecha_fin_contrato, auth_user_id, comentarios, sucursal')
      .eq('activo', true)
      .not('fecha_fin_contrato', 'is', null)
      .lt('fecha_fin_contrato', today);
    if (empErr) throw empErr;

    const procesados: any[] = [];

    for (const emp of employees || []) {
      const fechaFin: string = emp.fecha_fin_contrato;

      // Evitar duplicados
      const { data: existing } = await supabase
        .from('liquidaciones')
        .select('id')
        .eq('employee_id', emp.id)
        .eq('fecha_liquidacion', fechaFin)
        .maybeSingle();
      if (existing) continue;

      const lastWorkDay = new Date(fechaFin + 'T12:00:00');
      const fechaIngreso = new Date(emp.fecha_ingreso + 'T12:00:00');
      const year = lastWorkDay.getFullYear();
      const month = lastWorkDay.getMonth() + 1;
      const monthStr = String(month).padStart(2, '0');

      const salarioDiario = emp.salario_diario || Math.round(emp.salario_mensual / 30);
      const bonosMensuales = (emp.bono_puntualidad || 0) + (emp.bono_productividad || 0);

      const { data: pQ1 } = await supabase.from('payroll').select('pagado')
        .eq('employee_id', emp.id).eq('periodo', `${year}-${monthStr}-Q1`).maybeSingle();
      const { data: pQ2 } = await supabase.from('payroll').select('pagado')
        .eq('employee_id', emp.id).eq('periodo', `${year}-${monthStr}-Q2`).maybeSingle();

      const q1Pagada = pQ1?.pagado || false;
      const q2Pagada = pQ2?.pagado || false;

      const dayOfMonth = lastWorkDay.getDate();
      const ingresoMismoMes =
        fechaIngreso.getFullYear() === year && fechaIngreso.getMonth() + 1 === month;
      const ingresoDay = ingresoMismoMes ? fechaIngreso.getDate() : 1;
      const diasTramo = (inicio: number, fin: number) => {
        const start = Math.max(inicio, ingresoDay);
        return Math.max(0, Math.min(fin, dayOfMonth) - start + 1);
      };

      let diasProporcionales = 0;
      if (dayOfMonth <= 15) {
        if (!q1Pagada) diasProporcionales = diasTramo(1, 15);
      } else {
        if (!q1Pagada) diasProporcionales += diasTramo(1, 15);
        if (!q2Pagada) diasProporcionales += diasTramo(16, 31);
      }

      const salarioProporcional = Math.round(salarioDiario * diasProporcionales);
      const bonosProporcionales = Math.round(Math.round(bonosMensuales / 30) * diasProporcionales);

      const { data: vacs, error: vacationError } = await readVacationHistory(supabase, emp.id);
      if (vacationError) throw vacationError;
      const balance = vacationBalance(emp.fecha_ingreso, vacs || [], lastWorkDay.toISOString().slice(0, 10), false);
      const diasVacaciones = balance.settlementDays;
      const vacacionesMonto = Math.round(diasVacaciones * salarioDiario);

      const { data: primasAdeudadas } = await supabase.from('bonuses')
        .select('monto').eq('employee_id', emp.id).eq('aplicado', false)
        .like('concepto', '[VACACIONES]%');
      const primaVacacional = Math.round(
        vacacionesMonto * 0.25 + (primasAdeudadas || []).reduce((s, b) => s + Number(b.monto), 0)
      );

      // Aguinaldo proporcional
      const startOfYear = new Date(year, 0, 1);
      const effStart = fechaIngreso > startOfYear ? fechaIngreso : startOfYear;
      const daysThisYear = Math.floor((lastWorkDay.getTime() - effStart.getTime()) / 86400000) + 1;
      const { data: agData } = await supabase.from('payroll').select('aguinaldo')
        .eq('employee_id', emp.id).eq('aguinaldo_pagado', true).like('periodo', `${year}-%`);
      const aguinaldoPagado = (agData || []).reduce((s, p) => s + (p.aguinaldo || 0), 0);
      const aguinaldoProporcional = Math.max(
        0, Math.round((15 * salarioDiario * daysThisYear) / 365) - aguinaldoPagado
      );

      // Adeudos
      const { data: adv } = await supabase.from('advances').select('monto, motivo')
        .eq('employee_id', emp.id).eq('aplicado_en_quincena', false);
      const { data: ded } = await supabase.from('deductions').select('monto, concepto')
        .eq('employee_id', emp.id).eq('aplicado', false);
      const adeudosDetalle = [
        ...(adv || []).map((a) => ({ concepto: `Adelanto: ${a.motivo || 'Sin motivo'}`, monto: Number(a.monto) })),
        ...(ded || []).map((d) => ({ concepto: `Descuento: ${d.concepto}`, monto: Number(d.monto) })),
      ];
      const adeudos = adeudosDetalle.reduce((s, a) => s + a.monto, 0);

      const total = Math.round(
        salarioProporcional + bonosProporcionales + vacacionesMonto + primaVacacional + aguinaldoProporcional - adeudos
      );

      const { error: insErr } = await supabase.from('liquidaciones').insert({
        employee_id: emp.id,
        tipo: 'renuncia',
        estado: 'pendiente',
        fecha_liquidacion: fechaFin,
        salario_diario: salarioDiario,
        dias_trabajados_periodo: diasProporcionales,
        salario_proporcional: salarioProporcional,
        dias_vacaciones_pendientes: diasVacaciones,
        vacaciones_monto: vacacionesMonto,
        prima_vacacional: primaVacacional,
        aguinaldo_proporcional: aguinaldoProporcional,
        indemnizacion_3_meses: 0,
        prima_antiguedad: 0,
        total_liquidacion: total,
        comentarios: `Finiquito automático por fin de contrato temporal (${fechaFin}). Bonos proporcionales: ${fmt(bonosProporcionales)}${adeudos > 0 ? `. Adeudos descontados: ${fmt(adeudos)} (${adeudosDetalle.map((a) => a.concepto).join(', ')})` : ''}`,
      });
      if (insErr) {
        console.error('Error insertando liquidación', emp.id, insErr);
        continue;
      }

      // Baja inmediata del empleado
      await supabase.from('employees').update({
        activo: false,
        comentarios: `[FIN DE CONTRATO ${fechaFin}] Finiquito automático generado (pendiente de aprobación). Total: ${fmt(total)}.`,
      }).eq('id', emp.id);

      if (emp.auth_user_id) {
        try {
          await supabase.functions.invoke('toggle-employee-access', {
            body: { employeeId: emp.id, block: true },
          });
        } catch (e) {
          console.error('Error bloqueando portal', emp.id, e);
        }
      }

      procesados.push({
        nombre: `${emp.nombre} ${emp.apellido || ''}`.trim(),
        sucursal: emp.sucursal,
        fechaFin,
        dias: diasProporcionales,
        total,
      });
    }

    // Aviso por correo
    if (procesados.length > 0) {
      const resendKey = Deno.env.get('RESEND_API_KEY');
      const { data: config } = await supabase.from('configuraciones')
        .select('valor').eq('clave', 'notification_emails').maybeSingle();
      const recipients = (config?.valor || '').split(',').map((e: string) => e.trim()).filter(Boolean);

      const empresa = await leerEmpresa(supabase);
      if (!empresa.remitente) console.warn('Sin remitente configurado: no se envía el aviso de finiquitos');
      if (resendKey && recipients.length > 0 && empresa.remitente) {
        const rows = procesados.map((p) => `
          <tr>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${p.nombre}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${p.sucursal || '—'}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;">${p.fechaFin}</td>
            <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;">${fmt(p.total)}</td>
          </tr>`).join('');

        const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:20px;">
          <div style="background:${empresa.color};padding:20px;border-radius:8px 8px 0 0;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:20px;">Finiquitos automáticos por fin de contrato</h1>
          </div>
          <div style="background:#fff;padding:24px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;">
            <p style="color:#374151;font-size:15px;">Se generaron ${procesados.length} finiquito(s) <strong>pendientes de aprobación</strong>. Los empleados quedaron marcados como inactivos.</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <tr style="background:#f9fafb;">
                <th style="padding:8px 12px;border:1px solid #e5e7eb;text-align:left;">Empleado</th>
                <th style="padding:8px 12px;border:1px solid #e5e7eb;text-align:left;">Sucursal</th>
                <th style="padding:8px 12px;border:1px solid #e5e7eb;text-align:left;">Fin de contrato</th>
                <th style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;">Total</th>
              </tr>
              ${rows}
            </table>
            <p style="margin-top:20px;"><a href="${empresa.urlApp}/employees" style="background:${empresa.color};color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;">Revisar y aprobar</a></p>
          </div>
        </div>`;

        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resendKey}` },
          body: JSON.stringify({
            from: empresa.remitente,
            to: recipients,
            subject: `Finiquitos automáticos generados (${procesados.length})`,
            html,
          }),
        });
        console.log('Resend status', resp.status);
      }
    }

    return new Response(JSON.stringify({ success: true, procesados }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    console.error('auto-finiquito-contratos error', e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
