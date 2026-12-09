import { pendingAguinaldo } from '../_shared/aguinaldo.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.81.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface UpdatePayrollRequest {
  changeType: 'salary_adjustment' | 'advance' | 'deduction' | 'bonus' | 'vacation_approved' | 'absence_cleared';
  employeeId: string;
  changeDate: string;
  salaryHistoryId?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth guard: verify caller is admin/hr
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', user.id).in('role', ['admin', 'hr']).maybeSingle();
    if (!roleData) {
      return new Response(JSON.stringify({ error: 'Admin access required' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body: UpdatePayrollRequest = await req.json();
    const { changeType, employeeId, changeDate, salaryHistoryId } = body;

    console.log(`Processing ${changeType} for employee ${employeeId} on ${changeDate}`);

    // Helper: parse YYYY-MM-DD avoiding timezone drift (UTC-6)
    const parseDateSafe = (dateStr: string): Date => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return new Date(y, m - 1, d);
    };

    // Helper: bonos base proporcionales si el empleado ingresó dentro del mes del periodo.
    // Replica la lógica de generate-payrolls para mantener consistencia.
    const calcularBonosProporcionales = (
      bonoPuntualidadFull: number,
      bonoProductividadFull: number,
      fechaIngresoStr: string | null,
      periodo: string
    ): { puntualidad: number; productividad: number; esProporcional: boolean } => {
      if (!fechaIngresoStr) {
        return { puntualidad: bonoPuntualidadFull, productividad: bonoProductividadFull, esProporcional: false };
      }
      const [yearStr, monthStr] = periodo.split('-');
      const yearNum = parseInt(yearStr);
      const monthNum = parseInt(monthStr);
      const inicioMes = new Date(yearNum, monthNum - 1, 1);
      const finMes = new Date(yearNum, monthNum, 0);
      const fechaIngreso = parseDateSafe(fechaIngresoStr);

      const ingresoEnEsteMes = fechaIngreso >= inicioMes && fechaIngreso <= finMes;
      if (!ingresoEnEsteMes) {
        return { puntualidad: bonoPuntualidadFull, productividad: bonoProductividadFull, esProporcional: false };
      }

      const inicioCalc = fechaIngreso > inicioMes ? fechaIngreso : inicioMes;
      const diasTrabajadosEnMes = Math.ceil((finMes.getTime() - inicioCalc.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      const punt = Math.round((bonoPuntualidadFull / 30) * diasTrabajadosEnMes);
      const prod = Math.round((bonoProductividadFull / 30) * diasTrabajadosEnMes);
      console.log(`Bonos PROPORCIONALES: ingreso=${fechaIngresoStr}, periodo=${periodo}, días=${diasTrabajadosEnMes}, punt=${punt}, prod=${prod}`);
      return { puntualidad: punt, productividad: prod, esProporcional: true };
    };

    if (changeType === 'salary_adjustment') {
      // Para ajustes salariales, actualizar el período actual y TODAS las nóminas futuras no pagadas
      console.log('Updating current and future payrolls for salary adjustment...');

      // Obtener el ajuste salarial (debe estar aprobado)
      const { data: salaryHistory, error: historyError } = await supabase
        .from('salary_history')
        .select('*')
        .eq('id', salaryHistoryId!)
        .eq('estado', 'aprobado')
        .single();

      if (historyError || !salaryHistory) {
        console.log('Salary adjustment not found or not approved yet');
        return new Response(
          JSON.stringify({ 
            success: true, 
            message: 'Salary adjustment not found or pending approval',
            updated: false
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
        );
      }

      // Obtener todas las nóminas no pagadas del empleado donde:
      // - El período incluye la fecha del cambio (fecha_inicio <= changeDate <= fecha_fin)
      // - O son períodos futuros (fecha_inicio > changeDate)
      const { data: payrolls, error: payrollError } = await supabase
        .from('payroll')
        .select('*')
        .eq('employee_id', employeeId)
        .eq('pagado', false)
        .or(`and(fecha_inicio.lte.${changeDate},fecha_fin.gte.${changeDate}),fecha_inicio.gt.${changeDate}`);

      if (payrollError) throw payrollError;

      console.log(`Found ${payrolls?.length || 0} payrolls to update (current + future)`);

      // Actualizar cada nómina con el nuevo salario y bonos
      if (payrolls && payrolls.length > 0) {
        // Traer fecha_ingreso para proporcionalidad de salario y bonos
        const { data: empData } = await supabase
          .from('employees')
          .select('fecha_ingreso, fecha_fin_contrato')
          .eq('id', employeeId)
          .single();
        const fechaIngresoEmp = empData?.fecha_ingreso || null;
        const fechaIngresoDate = fechaIngresoEmp ? parseDateSafe(fechaIngresoEmp) : null;
        const fechaFinContrato = empData?.fecha_fin_contrato ? parseDateSafe(empData.fecha_fin_contrato) : null;

        for (const payroll of payrolls) {
          // Calcular salario quincenal proporcional basado en fecha_ingreso vs período
          const periodStart = parseDateSafe(payroll.fecha_inicio);
          const periodEnd = parseDateSafe(payroll.fecha_fin);
          const diasPeriodo = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;

          // Fin efectivo del período: recortado por fin de contrato (temporales)
          const periodEndEfectivo = fechaFinContrato && fechaFinContrato < periodEnd
            ? fechaFinContrato
            : periodEnd;

          let diasTrabajados = Math.max(
            0,
            Math.ceil((periodEndEfectivo.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1
          );
          if (fechaIngresoDate) {
            if (fechaIngresoDate > periodEndEfectivo) {
              diasTrabajados = 0;
            } else if (fechaIngresoDate > periodStart) {
              diasTrabajados = Math.ceil((periodEndEfectivo.getTime() - fechaIngresoDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
            }
          }
          // No re-deducir ausencias arbitrariamente: usar dias_trabajados existente como tope si es menor
          const diasFinales = Math.min(diasTrabajados, payroll.dias_trabajados ?? diasTrabajados);

          const salarioDiario = salaryHistory.salario_nuevo / 30;
          const salarioQuincenalCompleto = salaryHistory.salario_nuevo / 2;
          const salarioQuincenal = diasFinales >= diasPeriodo
            ? Math.round(salarioQuincenalCompleto)
            : Math.round(salarioDiario * diasFinales);
          
          // Determinar si es segunda quincena
          const [year, month, q] = payroll.periodo.split('-');
          const quincena = parseInt(q.replace('Q', ''));
          const esUltimaQuincena = quincena === 2;

          // Aplicar proporcionalidad si el empleado ingresó dentro del mes del periodo
          const proporc = calcularBonosProporcionales(
            salaryHistory.bono_puntualidad_nuevo || 0,
            salaryHistory.bono_productividad_nuevo || 0,
            fechaIngresoEmp,
            payroll.periodo
          );
          const proporcAnterior = calcularBonosProporcionales(
            salaryHistory.bono_puntualidad_anterior || 0,
            salaryHistory.bono_productividad_anterior || 0,
            fechaIngresoEmp,
            payroll.periodo
          );

          // Calcular nuevos bonos base (solo en segundas quincenas)
          const bonosBase = esUltimaQuincena 
            ? proporc.puntualidad + proporc.productividad
            : 0;

          // Mantener bonos de novedades existentes (restando los bonos base anteriores también proporcionales)
          const bonosNovedades = (payroll.bonos || 0) - (esUltimaQuincena 
            ? proporcAnterior.puntualidad + proporcAnterior.productividad
            : 0);
          
          const totalBonos = bonosBase + Math.max(0, bonosNovedades);

          const nuevoTotal = salarioQuincenal + totalBonos - (payroll.descuentos || 0) - (payroll.adelantos || 0);

          const { error: updateError } = await supabase
            .from('payroll')
            .update({
              dias_trabajados: diasFinales,
              salario_quincenal_calculado: salarioQuincenal,
              bonos: totalBonos,
              total_pagar: nuevoTotal,
            })
            .eq('id', payroll.id);

          if (updateError) {
            console.error(`Error updating payroll ${payroll.id}:`, updateError);
          } else {
            console.log(`Updated payroll ${payroll.periodo}: días=${diasFinales}/${diasPeriodo}, salario=${salarioQuincenal}${proporc.esProporcional ? ' (bonos proporcional)' : ''}`);
          }
        }
      }
    } else if (changeType === 'vacation_approved' || changeType === 'absence_cleared') {
      // Recalcular días trabajados de la(s) nómina(s) afectadas considerando:
      // - Días calendario del periodo
      // - Fecha de ingreso del empleado
      // - Ausencias reales NO cubiertas por vacaciones aprobadas o permisos aprobados
      console.log(`Recalculating worked days for ${changeType}...`);

      const { data: empData } = await supabase
        .from('employees')
        .select('salario_mensual, fecha_ingreso, bono_puntualidad, fecha_fin_contrato')
        .eq('id', employeeId)
        .single();

      if (!empData) {
        return new Response(
          JSON.stringify({ success: false, error: 'Employee not found' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 }
        );
      }

      const fechaIngresoEmp = empData.fecha_ingreso ? parseDateSafe(empData.fecha_ingreso) : null;
      const fechaFinContratoEmp = empData.fecha_fin_contrato ? parseDateSafe(empData.fecha_fin_contrato) : null;
      const salarioMensual = Number(empData.salario_mensual) || 0;
      const salarioDiarioEmp = salarioMensual / 30;

      // Encontrar nóminas no pagadas que incluyen el changeDate o son futuras cercanas (hasta 60 días)
      const { data: targetPayrolls } = await supabase
        .from('payroll')
        .select('*')
        .eq('employee_id', employeeId)
        .eq('pagado', false)
        .lte('fecha_inicio', changeDate)
        .gte('fecha_fin', changeDate);

      if (!targetPayrolls || targetPayrolls.length === 0) {
        console.log(`No unpaid payroll covers date ${changeDate}`);
        return new Response(
          JSON.stringify({ success: true, message: 'No matching payroll', updated: false }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
        );
      }

      // Cargar vacaciones aprobadas, permisos aprobados y feriados
      const [vacacionesRes, permisosRes, holidaysRes] = await Promise.all([
        supabase
          .from('vacations')
          .select('fecha_inicio, fecha_fin')
          .eq('employee_id', employeeId)
          .eq('estado', 'aprobado'),
        supabase
          .from('employee_requests')
          .select('details, type')
          .eq('employee_id', employeeId)
          .eq('status', 'aprobado')
          .in('type', ['absence', 'permission', 'justified_absence', 'license']),
        supabase.from('holidays').select('fecha'),
      ]);

      const vacaciones = vacacionesRes.data || [];
      const permisos = permisosRes.data || [];
      const holidaySet = new Set<string>((holidaysRes.data || []).map((h: any) => h.fecha));

      // Helper: ¿está la fecha cubierta por vacaciones, permisos aprobados o feriados?
      const isExcused = (dateStr: string): boolean => {
        if (holidaySet.has(dateStr)) return true;
        for (const v of vacaciones) {
          if (dateStr >= v.fecha_inicio && dateStr <= v.fecha_fin) return true;
        }
        for (const p of permisos) {
          const d = (p.details as any) || {};
          if (d.fecha === dateStr) return true;
          if (d.fecha_inicio && dateStr >= d.fecha_inicio && dateStr <= (d.fecha_fin || d.fecha_inicio)) return true;
        }
        return false;
      };

      let updatedCount = 0;
      for (const payroll of targetPayrolls) {
        const periodStart = parseDateSafe(payroll.fecha_inicio);
        const periodEndReal = parseDateSafe(payroll.fecha_fin);
        const diasPeriodo = Math.round((periodEndReal.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;

        // Fin efectivo: recortado por la fecha de fin de contrato (empleados temporales)
        const periodEnd = fechaFinContratoEmp && fechaFinContratoEmp < periodEndReal
          ? fechaFinContratoEmp
          : periodEndReal;

        // Días cubiertos por contrato (respetando fecha_ingreso y fin de contrato)
        let diasCubiertosPorContrato = Math.max(
          0,
          Math.round((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1
        );
        if (fechaIngresoEmp) {
          if (fechaIngresoEmp > periodEnd) {
            diasCubiertosPorContrato = 0;
          } else if (fechaIngresoEmp > periodStart) {
            diasCubiertosPorContrato = Math.round((periodEnd.getTime() - fechaIngresoEmp.getTime()) / (1000 * 60 * 60 * 24)) + 1;
          }
        }


        // Contar ausencias reales (registros 'ausencia') NO excusadas
        const { data: ausenciasRecords } = await supabase
          .from('attendance_records')
          .select('recorded_at')
          .eq('employee_id', employeeId)
          .eq('type', 'ausencia')
          .gte('recorded_at', `${payroll.fecha_inicio}T00:00:00`)
          .lte('recorded_at', `${payroll.fecha_fin}T23:59:59`);

        const ausenciasNoExcusadas = (ausenciasRecords || []).filter((r: any) => {
          const dateStr = String(r.recorded_at).substring(0, 10);
          return !isExcused(dateStr);
        }).length;

        const nuevoDiasTrabajados = Math.max(0, diasCubiertosPorContrato - ausenciasNoExcusadas);
        const nuevoSalarioQuincenal = nuevoDiasTrabajados >= diasPeriodo
          ? Math.round(salarioMensual / 2)
          : Math.round(salarioDiarioEmp * nuevoDiasTrabajados);

        // Si no hay ausencias no excusadas en el mes y el bono fue excluido por ausencia,
        // restaurar el bono (el flag se limpia para que se recalcule normalmente)
        const monthPrefix = payroll.periodo.substring(0, 7);
        const { data: monthlyPayrolls } = await supabase
          .from('payroll')
          .select('id, fecha_inicio, fecha_fin, bono_puntualidad_override_manual')
          .eq('employee_id', employeeId)
          .eq('pagado', false)
          .like('periodo', `${monthPrefix}%`);

        let restoreBonus = false;
        if (
          empData.bono_puntualidad && Number(empData.bono_puntualidad) > 0
          && payroll.bono_puntualidad_excluido
          && !payroll.bono_puntualidad_override_manual
        ) {
          // Verificar todas las quincenas del mes
          let totalAusenciasMes = 0;
          for (const mp of (monthlyPayrolls || [])) {
            const { data: mpAusencias } = await supabase
              .from('attendance_records')
              .select('recorded_at')
              .eq('employee_id', employeeId)
              .eq('type', 'ausencia')
              .gte('recorded_at', `${mp.fecha_inicio}T00:00:00`)
              .lte('recorded_at', `${mp.fecha_fin}T23:59:59`);
            totalAusenciasMes += (mpAusencias || []).filter((r: any) => {
              const dateStr = String(r.recorded_at).substring(0, 10);
              return !isExcused(dateStr);
            }).length;
          }
          if (totalAusenciasMes === 0) {
            restoreBonus = true;
          }
        }

        // Recalcular total con los valores actuales de bonos/descuentos/adelantos
        const updatePayload: any = {
          dias_trabajados: nuevoDiasTrabajados,
          salario_quincenal_calculado: nuevoSalarioQuincenal,
          total_pagar: nuevoSalarioQuincenal
            + Number(payroll.bonos || 0)
            + pendingAguinaldo(payroll)
            - Number(payroll.descuentos || 0)
            - Number(payroll.adelantos || 0),
        };

        if (restoreBonus) {
          updatePayload.bono_puntualidad_excluido = false;
          updatePayload.bono_puntualidad_descuento_pct = 100;
          updatePayload.bono_puntualidad_comentario = null;
          // Restaurar también en otras quincenas del mismo mes (respetando override manual)
          for (const mp of (monthlyPayrolls || [])) {
            if (mp.id !== payroll.id && !mp.bono_puntualidad_override_manual) {
              await supabase
                .from('payroll')
                .update({
                  bono_puntualidad_excluido: false,
                  bono_puntualidad_descuento_pct: 100,
                  bono_puntualidad_comentario: null,
                })
                .eq('id', mp.id);
            }
          }
        }

        const { error: upErr } = await supabase
          .from('payroll')
          .update(updatePayload)
          .eq('id', payroll.id);

        if (upErr) {
          console.error(`Error updating payroll ${payroll.id}:`, upErr);
        } else {
          updatedCount++;
          console.log(`Updated payroll ${payroll.periodo}: días=${nuevoDiasTrabajados}/${diasPeriodo}, salario=${nuevoSalarioQuincenal}, restoreBonus=${restoreBonus}`);
        }
      }

      return new Response(
        JSON.stringify({ success: true, message: `Updated ${updatedCount} payrolls`, updated: updatedCount > 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    } else {
      // Para adelantos, descuentos y bonos: actualizar solo la nómina del período correspondiente
      console.log(`Updating payroll for ${changeType}...`);


      // Determinar el período de la fecha
      const date = new Date(changeDate);
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const day = date.getDate();
      const quincena = day <= 15 ? 1 : 2;
      const periodo = `${year}-${String(month).padStart(2, '0')}-Q${quincena}`;

      console.log(`Looking for payroll in period: ${periodo}`);

      // Buscar la nómina del período
      const { data: payroll, error: payrollError } = await supabase
        .from('payroll')
        .select('*')
        .eq('employee_id', employeeId)
        .eq('periodo', periodo)
        .eq('pagado', false)
        .maybeSingle();

      if (payrollError) throw payrollError;

      if (!payroll) {
        console.log(`No unpaid payroll found for period ${periodo}`);
        return new Response(
          JSON.stringify({ 
            success: true, 
            message: 'No unpaid payroll found for this period',
            updated: false
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
        );
      }

      // Recalcular adelantos, descuentos y bonos del período
      const fechaInicio = payroll.fecha_inicio;
      const fechaFin = payroll.fecha_fin;

      // Obtener adelantos que NO tienen devolución vinculada
      const { data: adelantosConDevolucion } = await supabase
        .from('deductions')
        .select('advance_id')
        .eq('employee_id', employeeId)
        .not('advance_id', 'is', null);
      
      const adelantosExcluidos = new Set((adelantosConDevolucion || []).map(d => d.advance_id));

      const [adelantosRes, descuentosRes, bonosRes] = await Promise.all([
        supabase
          .from('advances')
          .select('id, monto')
          .eq('employee_id', employeeId)
          .gte('fecha', fechaInicio)
          .lte('fecha', fechaFin).or('metodo_entrega.is.null,metodo_entrega.neq.efectivo'),
        supabase
          .from('deductions')
          .select('monto, advance_id')
          .eq('employee_id', employeeId)
          .gte('fecha', fechaInicio)
          .lte('fecha', fechaFin),
        supabase
          .from('bonuses')
          .select('monto, concepto')
          .eq('employee_id', employeeId)
          .gte('fecha', fechaInicio)
          .lte('fecha', fechaFin),
      ]);

      if (adelantosRes.error) throw adelantosRes.error;
      if (descuentosRes.error) throw descuentosRes.error;
      if (bonosRes.error) throw bonosRes.error;

      // Excluir adelantos que tienen devolución vinculada
      const adelantosFiltrados = (adelantosRes.data || []).filter(a => !adelantosExcluidos.has(a.id));
      const totalAdelantos = adelantosFiltrados.reduce((sum, a) => sum + Number(a.monto), 0);
      
      // Los descuentos de devolución SÍ se cuentan (reemplazan al adelanto)
      const totalDescuentos = (descuentosRes.data || []).reduce((sum, d) => sum + Number(d.monto), 0);
      
      // Separate regular bonuses from compensation extras
      // [COMPENSACIÓN] and [VACACIONES] (prima vacacional) are paid in any fortnight
      // and shown as their own line on the receipt — they must NOT be lumped into `bonos`
      // (which represents recurring monthly bonuses paid only in Q2).
      const allBonuses = bonosRes.data || [];
      const isExtraConcept = (c: string | null | undefined) =>
        !!c && (c.startsWith('[COMPENSACIÓN]') || c.startsWith('[VACACIONES]'));
      const regularBonuses = allBonuses.filter(b => !isExtraConcept(b.concepto));
      const compensationExtras = allBonuses.filter(b => isExtraConcept(b.concepto));

      // Regular bonuses only in second fortnight, compensation extras in any fortnight
      const bonosNovedades = quincena === 2
        ? regularBonuses.reduce((sum, b) => sum + Number(b.monto), 0)
        : 0;
      const compensacionesExtras = compensationExtras.reduce((sum, b) => sum + Number(b.monto), 0);

      // Recalcular bonos base del empleado actual (solo en segundas quincenas)
      const { data: employee } = await supabase
        .from('employees')
        .select('bono_puntualidad, bono_productividad, fecha_ingreso')
        .eq('id', employeeId)
        .single();

      // Aplicar proporcionalidad por mes de ingreso (consistente con generate-payrolls)
      const proporcBonos = employee
        ? calcularBonosProporcionales(
            Number(employee.bono_puntualidad) || 0,
            Number(employee.bono_productividad) || 0,
            employee.fecha_ingreso,
            payroll.periodo
          )
        : { puntualidad: 0, productividad: 0, esProporcional: false };

      // bonos stores FULL (proporcional) unadjusted amount (for display)
      const bonosBase = quincena === 2 && employee
        ? proporcBonos.puntualidad + proporcBonos.productividad
        : 0;

      // Calculate adjusted bonuses for total_pagar (respecting exclusion flags) — sobre el monto proporcional
      let bonosBaseAdjusted = bonosBase;
      if (quincena === 2 && employee) {
        let adjPunt = proporcBonos.puntualidad;
        let adjProd = proporcBonos.productividad;
        if (payroll.bono_puntualidad_excluido) {
          adjPunt = 0;
        } else if (payroll.bono_puntualidad_descuento_pct < 100) {
          adjPunt = Math.round(adjPunt * payroll.bono_puntualidad_descuento_pct / 100);
        }
        if (payroll.bono_productividad_excluido) {
          adjProd = 0;
        } else if (payroll.bono_productividad_descuento_pct < 100) {
          adjProd = Math.round(adjProd * payroll.bono_productividad_descuento_pct / 100);
        }
        bonosBaseAdjusted = adjPunt + adjProd;
      }

      const totalBonos = bonosBase + bonosNovedades + compensacionesExtras;
      const nuevoTotal = Number(payroll.salario_quincenal_calculado) + pendingAguinaldo(payroll) + bonosBaseAdjusted + bonosNovedades + compensacionesExtras - totalDescuentos - totalAdelantos;

      const { error: updateError } = await supabase
        .from('payroll')
        .update({
          bono_puntualidad_monto: quincena === 2 && employee ? proporcBonos.puntualidad : 0,
          bono_productividad_monto: quincena === 2 && employee ? proporcBonos.productividad : 0,
          bonos: totalBonos,
          descuentos: totalDescuentos,
          adelantos: totalAdelantos,
          total_pagar: nuevoTotal,
        })
        .eq('id', payroll.id);

      if (updateError) throw updateError;

      console.log(`Successfully updated payroll for period ${periodo}`);
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Payroll updated successfully',
        updated: true
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    console.error('Error updating payroll:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
