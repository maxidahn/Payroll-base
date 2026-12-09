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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Mexico timezone offset
    const nowUtc = new Date();
    const mexicoOffset = -6 * 60;
    const mexicoTime = new Date(nowUtc.getTime() + mexicoOffset * 60 * 1000);
    const today = mexicoTime.toISOString().split('T')[0];

    console.log(`🔄 Rechecking attendance for ${today}`);

    // Holiday short-circuit: if today is a holiday, skip all absence/late detection
    const { data: todayHoliday } = await supabase
      .from('holidays')
      .select('id, nombre')
      .eq('fecha', today)
      .maybeSingle();
    if (todayHoliday) {
      console.log(`🎉 ${today} is a holiday (${todayHoliday.nombre}) — skipping recheck`);
      return new Response(JSON.stringify({
        success: true,
        date: today,
        skipped: 'holiday',
        holiday: todayHoliday.nombre,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Fetch tolerance setting
    let toleranciaMinutos = 15;
    const { data: tolConfig } = await supabase
      .from('configuraciones')
      .select('valor')
      .eq('clave', 'tolerancia_entrada_minutos')
      .single();
    if (tolConfig?.valor) {
      toleranciaMinutos = parseInt(tolConfig.valor, 10) || 15;
    }

    // Fetch all attendance records for today
    const { data: records, error: recErr } = await supabase
      .from('attendance_records')
      .select('id, employee_id, type, recorded_at, is_late, is_early_departure')
      .gte('recorded_at', `${today}T00:00:00-06:00`)
      .lte('recorded_at', `${today}T23:59:59-06:00`);

    if (recErr) {
      console.error('Error fetching records:', recErr.message);
      return new Response(JSON.stringify({ error: recErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const safeRecords = records || [];

    // Gather unique employee IDs
    const employeeIds = [...new Set(safeRecords.map(r => r.employee_id))];

    // Fetch employees with schedule info (only for those with records)
    let empMap = new Map<string, any>();
    if (employeeIds.length > 0) {
      const { data: employees } = await supabase
        .from('employees')
        .select('id, hora_entrada, hora_salida, asistencia_requerida, horarios_por_dia, bono_puntualidad')
        .in('id', employeeIds);

      if (employees) {
        empMap = new Map(employees.map(e => [e.id, e]));
      }
    }

    // Fetch approved schedule overrides for today
    const { data: allOverrides } = await supabase
      .from('employee_requests')
      .select('employee_id, details')
      .eq('type', 'schedule_change')
      .eq('status', 'aprobado');

    // Build override map per employee
    const overrideMap = new Map<string, { hora_entrada?: string; hora_salida?: string }>();
    if (allOverrides) {
      for (const ov of allOverrides) {
        const d = ov.details as any;
        if (!d) continue;
        const matchesSingle = d.fecha === today;
        const matchesRange = d.fecha_inicio && today >= d.fecha_inicio && today <= (d.fecha_fin || d.fecha_inicio);
        if (matchesSingle || matchesRange) {
          const existing = overrideMap.get(ov.employee_id) || {};
          if (d.hora_entrada) existing.hora_entrada = d.hora_entrada;
          if (d.hora_salida) existing.hora_salida = d.hora_salida;
          overrideMap.set(ov.employee_id, existing);
        }
      }
    }

    // Day key for per-day schedule
    const DAY_MAP = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const dayKey = DAY_MAP[mexicoTime.getDay()];

    let updatedCount = 0;
    let lateChanges: string[] = [];

    for (const record of safeRecords) {
      const emp = empMap.get(record.employee_id);
      if (!emp || !emp.asistencia_requerida) continue;

      // Resolve per-day schedule
      const perDay = emp.horarios_por_dia as Record<string, { entrada: string; salida: string }> | null;
      const daySchedule = perDay?.[dayKey];
      let baseEntrada = daySchedule?.entrada || emp.hora_entrada;
      let baseSalida = daySchedule?.salida || emp.hora_salida;

      // Apply overrides
      const override = overrideMap.get(record.employee_id);
      if (override?.hora_entrada) baseEntrada = override.hora_entrada;
      if (override?.hora_salida) baseSalida = override.hora_salida;

      // Parse recorded time in Mexico
      const recordedUtc = new Date(record.recorded_at);
      const recordedMexico = new Date(recordedUtc.getTime() + mexicoOffset * 60 * 1000);

      let newIsLate = false;
      let newIsEarlyDeparture = false;

      if (record.type === 'entrada' && baseEntrada) {
        const [h, m] = baseEntrada.split(':').map(Number);
        const scheduled = new Date(recordedMexico);
        scheduled.setHours(h, m, 0, 0);
        const toleranceMs = toleranciaMinutos * 60 * 1000;
        newIsLate = recordedMexico.getTime() > scheduled.getTime() + toleranceMs;
      }

      if (record.type === 'salida' && baseSalida) {
        const [h, m] = baseSalida.split(':').map(Number);
        const scheduled = new Date(recordedMexico);
        scheduled.setHours(h, m, 0, 0);
        const toleranceMs = toleranciaMinutos * 60 * 1000;
        newIsEarlyDeparture = recordedMexico.getTime() < scheduled.getTime() - toleranceMs;
      }

      // Check if values changed
      const currentLate = record.is_late || false;
      const currentEarly = record.is_early_departure || false;

      if (newIsLate !== currentLate || newIsEarlyDeparture !== currentEarly) {
        await supabase
          .from('attendance_records')
          .update({
            is_late: newIsLate,
            is_early_departure: newIsEarlyDeparture,
          })
          .eq('id', record.id);

        updatedCount++;
        const change = record.type === 'entrada'
          ? `Employee ${record.employee_id}: is_late ${currentLate} → ${newIsLate}`
          : `Employee ${record.employee_id}: is_early_departure ${currentEarly} → ${newIsEarlyDeparture}`;
        lateChanges.push(change);
        console.log(`✅ ${change}`);

        // Handle punctuality bonus changes for entrada
        if (record.type === 'entrada' && emp.bono_puntualidad && emp.bono_puntualidad > 0) {
          const monthPrefix = today.substring(0, 7); // YYYY-MM

          if (newIsLate && !currentLate) {
            // Was on time, now late → exclude bonus
            const { data: payrolls } = await supabase
              .from('payroll')
              .select('id')
              .eq('employee_id', record.employee_id)
              .eq('pagado', false)
              .like('periodo', `${monthPrefix}%`)
              .eq('bono_puntualidad_excluido', false)
              .eq('bono_puntualidad_override_manual', false);

            if (payrolls) {
              for (const p of payrolls) {
                await supabase
                  .from('payroll')
                  .update({
                    bono_puntualidad_excluido: true,
                    bono_puntualidad_descuento_pct: 100,
                    bono_puntualidad_comentario: `Descuento automático por llegada tarde el ${today} (corrección nocturna)`,
                  })
                  .eq('id', p.id);
              }
              console.log(`💰 Bonus excluded for employee ${record.employee_id}`);
            }
          } else if (!newIsLate && currentLate) {
            // Was late, now on time → check if there are other late records this month
            const { data: otherLateRecords } = await supabase
              .from('attendance_records')
              .select('id')
              .eq('employee_id', record.employee_id)
              .eq('type', 'entrada')
              .eq('is_late', true)
              .gte('recorded_at', `${monthPrefix}-01T00:00:00-06:00`)
              .lte('recorded_at', `${today}T23:59:59-06:00`)
              .neq('id', record.id);

            // Only restore bonus if no other late arrivals this month
            if (!otherLateRecords || otherLateRecords.length === 0) {
              const { data: payrolls } = await supabase
                .from('payroll')
                .select('id')
                .eq('employee_id', record.employee_id)
                .eq('pagado', false)
                .like('periodo', `${monthPrefix}%`)
                .eq('bono_puntualidad_excluido', true)
                .eq('bono_puntualidad_override_manual', false);

              if (payrolls) {
                for (const p of payrolls) {
                  await supabase
                    .from('payroll')
                    .update({
                      bono_puntualidad_excluido: false,
                      bono_puntualidad_descuento_pct: 100,
                      bono_puntualidad_comentario: `Bono restaurado: corrección de horario el ${today}`,
                    })
                    .eq('id', p.id);
                }
                console.log(`💚 Bonus restored for employee ${record.employee_id}`);
              }
            }
          }
        }
      }
    }

    console.log(`🏁 Recheck complete: ${updatedCount} records updated out of ${safeRecords.length}`);

    // ─── No-show absence detection ───
    // Fetch ALL active employees with asistencia_requerida (only those already onboarded)
    const { data: allRequiredEmployees } = await supabase
      .from('employees')
      .select('id, hora_entrada, hora_salida, horarios_por_dia, bono_puntualidad, sucursal, fecha_ingreso')
      .eq('activo', true)
      .eq('asistencia_requerida', true)
      .lte('fecha_ingreso', today);

    let absencesCreated = 0;

    if (allRequiredEmployees && allRequiredEmployees.length > 0) {
      // Get all employee IDs that DO have at least one attendance record today
      const employeesWithAttendance = new Set(safeRecords.map(r => r.employee_id));

      // Fetch approved vacations covering today
      const { data: activeVacations } = await supabase
        .from('vacations')
        .select('employee_id')
        .eq('estado', 'aprobado')
        .lte('fecha_inicio', today)
        .gte('fecha_fin', today);
      const onVacation = new Set(activeVacations?.map(v => v.employee_id) || []);

      // Fetch approved absence/license requests covering today
      const { data: absenceRequests } = await supabase
        .from('employee_requests')
        .select('employee_id, details')
        .in('type', ['justified_absence', 'absence', 'permission', 'license'])
        .eq('status', 'aprobado');
      const excusedAbsence = new Set<string>();
      if (absenceRequests) {
        for (const ar of absenceRequests) {
          const d = ar.details as any;
          if (!d) continue;
          const matchesSingle = d.fecha === today;
          const matchesRange = d.fecha_inicio && today >= d.fecha_inicio && today <= (d.fecha_fin || d.fecha_inicio);
          if (matchesSingle || matchesRange) {
            excusedAbsence.add(ar.employee_id);
          }
        }
      }

      // Get the first sucursal as fallback for the absence record
      const { data: firstSucursal } = await supabase
        .from('sucursales')
        .select('id')
        .eq('activo', true)
        .limit(1)
        .single();

      for (const emp of allRequiredEmployees) {
        // Skip if already has attendance today
        if (employeesWithAttendance.has(emp.id)) continue;
        // Skip if on vacation or excused absence
        if (onVacation.has(emp.id)) continue;
        if (excusedAbsence.has(emp.id)) continue;

        // Check per-day schedule — if the employee has no schedule for today, skip (day off)
        const perDay = emp.horarios_por_dia as Record<string, { entrada: string; salida: string; activo?: boolean }> | null;
        if (perDay) {
          const daySchedule = perDay[dayKey];
          // If per-day schedule exists but day is inactive or missing, it's a day off
          if (!daySchedule || daySchedule.activo === false) continue;
        } else {
          // No per-day schedule: skip Sunday and Saturday by default
          const todayDow = mexicoTime.getDay();
          if (todayDow === 0 || todayDow === 6) continue;
          if (!emp.hora_entrada) continue;
        }

        // Also check for approved schedule override that cancels the day
        const override = overrideMap.get(emp.id);

        // Get the sucursal for this employee
        const { data: empSucursal } = await supabase
          .from('sucursales')
          .select('id')
          .eq('nombre', emp.sucursal)
          .limit(1)
          .single();

        const sucursalId = empSucursal?.id || firstSucursal?.id;
        if (!sucursalId) continue;

        // Insert an absence record
        await supabase
          .from('attendance_records')
          .insert({
            employee_id: emp.id,
            sucursal_id: sucursalId,
            type: 'ausencia',
            verified: false,
            is_late: false,
            is_early_departure: false,
            latitude: null,
            longitude: null,
            distance_meters: null,
          });

        absencesCreated++;
        console.log(`🚫 Absence recorded for employee ${emp.id} (no check-in today)`);

        // Deduct the work day from the current payroll period
        {
          const { data: currentPayroll } = await supabase
            .from('payroll')
            .select('id, dias_trabajados, salario_quincenal_calculado, bonos, descuentos, adelantos, aguinaldo, aguinaldo_pagado, employee_id')
            .eq('employee_id', emp.id)
            .eq('pagado', false)
            .lte('fecha_inicio', today)
            .gte('fecha_fin', today)
            .limit(1)
            .single();

          if (currentPayroll && currentPayroll.dias_trabajados > 0) {
            // Fetch employee salary to recalculate
            const { data: empData } = await supabase
              .from('employees')
              .select('salario_mensual')
              .eq('id', emp.id)
              .single();

            const newDias = currentPayroll.dias_trabajados - 1;
            const salarioDiario = (empData?.salario_mensual || 0) / 30;
            const newSalarioQuincenal = Math.round(salarioDiario * newDias);
            const newTotal = newSalarioQuincenal
              + (currentPayroll.bonos || 0)
              + pendingAguinaldo(currentPayroll)
              - (currentPayroll.descuentos || 0)
              - (currentPayroll.adelantos || 0);

            await supabase
              .from('payroll')
              .update({
                dias_trabajados: newDias,
                salario_quincenal_calculado: newSalarioQuincenal,
                total_pagar: newTotal,
              })
              .eq('id', currentPayroll.id);

            console.log(`📉 Deducted 1 day for employee ${emp.id}: ${currentPayroll.dias_trabajados} → ${newDias} days, new total: ${newTotal}`);
          }
        }

        // Exclude punctuality bonus for the month
        if (emp.bono_puntualidad && emp.bono_puntualidad > 0) {
          const monthPrefix = today.substring(0, 7);
          const { data: payrolls } = await supabase
            .from('payroll')
            .select('id')
            .eq('employee_id', emp.id)
            .eq('pagado', false)
            .like('periodo', `${monthPrefix}%`)
            .eq('bono_puntualidad_excluido', false)
            .eq('bono_puntualidad_override_manual', false);

          if (payrolls && payrolls.length > 0) {
            for (const p of payrolls) {
              await supabase
                .from('payroll')
                .update({
                  bono_puntualidad_excluido: true,
                  bono_puntualidad_descuento_pct: 100,
                  bono_puntualidad_comentario: `Descuento automático por ausencia el ${today}`,
                })
                .eq('id', p.id);
            }
            console.log(`💰 Bonus excluded for absent employee ${emp.id}`);
          }
        }
      }
    }

    console.log(`🏁 Absence detection complete: ${absencesCreated} absences recorded`);

    return new Response(JSON.stringify({
      success: true,
      date: today,
      total_records: records?.length || 0,
      updated: updatedCount,
      changes: lateChanges,
      absences_created: absencesCreated,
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
