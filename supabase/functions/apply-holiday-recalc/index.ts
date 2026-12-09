import { pendingAguinaldo } from '../_shared/aguinaldo.ts';
import { requireInternal } from '../_shared/internalAuth.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  const denied = await requireInternal(req,false);
  if (denied) return denied;
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { fecha } = await req.json();
    if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return new Response(JSON.stringify({ error: 'fecha (YYYY-MM-DD) requerida' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    console.log(`🎉 Aplicando feriado ${fecha}`);

    const dayStart = `${fecha}T00:00:00-06:00`;
    const dayEnd = `${fecha}T23:59:59-06:00`;
    const monthPrefix = fecha.substring(0, 7);

    // 1. Recolectar registros del día
    const { data: dayRecords } = await supabase
      .from('attendance_records')
      .select('id, employee_id, type, is_late')
      .gte('recorded_at', dayStart)
      .lte('recorded_at', dayEnd);

    const absenceIds: string[] = [];
    const lateIds: string[] = [];
    const absentEmployees = new Set<string>();
    const lateEmployees = new Set<string>();

    for (const r of dayRecords || []) {
      if (r.type === 'ausencia') {
        absenceIds.push(r.id);
        absentEmployees.add(r.employee_id);
      } else if (r.type === 'entrada' && r.is_late) {
        lateIds.push(r.id);
        lateEmployees.add(r.employee_id);
      }
    }

    // 2. Eliminar ausencias y limpiar retardos del día
    if (absenceIds.length > 0) {
      await supabase.from('attendance_records').delete().in('id', absenceIds);
    }
    if (lateIds.length > 0) {
      await supabase
        .from('attendance_records')
        .update({ is_late: false })
        .in('id', lateIds);
    }

    // 3. Restaurar día descontado en la nómina de la quincena que contiene el feriado
    let payrollsRestored = 0;
    for (const empId of absentEmployees) {
      const { data: payroll } = await supabase
        .from('payroll')
        .select('id, dias_trabajados, bonos, descuentos, adelantos, aguinaldo, aguinaldo_pagado')
        .eq('employee_id', empId)
        .eq('pagado', false)
        .lte('fecha_inicio', fecha)
        .gte('fecha_fin', fecha)
        .limit(1)
        .maybeSingle();

      if (!payroll) continue;

      const { data: empData } = await supabase
        .from('employees')
        .select('salario_mensual')
        .eq('id', empId)
        .single();

      const newDias = (payroll.dias_trabajados || 0) + 1;
      const salarioDiario = (empData?.salario_mensual || 0) / 30;
      const newSalarioQuincenal = Math.round(salarioDiario * newDias);
      const newTotal = newSalarioQuincenal
        + (payroll.bonos || 0)
        + pendingAguinaldo(payroll)
        - (payroll.descuentos || 0)
        - (payroll.adelantos || 0);

      await supabase
        .from('payroll')
        .update({
          dias_trabajados: newDias,
          salario_quincenal_calculado: newSalarioQuincenal,
          total_pagar: newTotal,
        })
        .eq('id', payroll.id);
      payrollsRestored++;
    }

    // 4. Restaurar bono de puntualidad del mes si ya no quedan incidentes
    const affectedEmployees = new Set<string>([...absentEmployees, ...lateEmployees]);
    let bonusesRestored = 0;
    for (const empId of affectedEmployees) {
      const monthStart = `${monthPrefix}-01T00:00:00-06:00`;
      // último día del mes
      const [y, m] = monthPrefix.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const monthEnd = `${monthPrefix}-${String(lastDay).padStart(2, '0')}T23:59:59-06:00`;

      const { data: remainingLate } = await supabase
        .from('attendance_records')
        .select('id')
        .eq('employee_id', empId)
        .eq('type', 'entrada')
        .eq('is_late', true)
        .gte('recorded_at', monthStart)
        .lte('recorded_at', monthEnd)
        .limit(1);

      const { data: remainingAbsence } = await supabase
        .from('attendance_records')
        .select('id')
        .eq('employee_id', empId)
        .eq('type', 'ausencia')
        .gte('recorded_at', monthStart)
        .lte('recorded_at', monthEnd)
        .limit(1);

      if ((remainingLate?.length || 0) === 0 && (remainingAbsence?.length || 0) === 0) {
        const { data: payrolls } = await supabase
          .from('payroll')
          .select('id')
          .eq('employee_id', empId)
          .eq('pagado', false)
          .like('periodo', `${monthPrefix}%`)
          .eq('bono_puntualidad_excluido', true)
          .eq('bono_puntualidad_override_manual', false);

        if (payrolls && payrolls.length > 0) {
          for (const p of payrolls) {
            await supabase
              .from('payroll')
              .update({
                bono_puntualidad_excluido: false,
                bono_puntualidad_comentario: `Bono restaurado: ${fecha} marcado como día feriado`,
              })
              .eq('id', p.id);
          }
          bonusesRestored++;
        }
      }
    }

    console.log(`✅ Feriado ${fecha}: ${absenceIds.length} ausencias eliminadas, ${lateIds.length} retardos limpiados, ${payrollsRestored} nóminas restauradas, ${bonusesRestored} bonos restaurados`);

    return new Response(JSON.stringify({
      success: true,
      fecha,
      absences_removed: absenceIds.length,
      lates_cleared: lateIds.length,
      payrolls_restored: payrollsRestored,
      bonuses_restored: bonusesRestored,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Error:', err);
    return new Response(JSON.stringify({ error: 'Error interno', details: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
