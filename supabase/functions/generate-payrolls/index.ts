import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.81.1';
import { annualAguinaldo, isAguinaldoPeriod, pendingAguinaldo } from '../_shared/aguinaldo.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Employee {
  id: string;
  nombre: string;
  apellido: string;
  salario_mensual: number;
  bono_productividad: number;
  bono_puntualidad: number;
  activo: boolean;
  fecha_ingreso: string;
  fecha_fin_contrato?: string | null;
  tipo_contratacion?: string | null;
}

// Helper function to parse date strings safely (avoiding timezone issues)
function parseDateSafe(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

// Calcula los días trabajados en un período considerando la fecha de ingreso
function calcularDiasTrabajados(
  fechaIngreso: Date,
  fechaInicio: Date,
  fechaFin: Date
): number {
  // Si el empleado ingresó antes del inicio del período, trabajó todos los días
  if (fechaIngreso <= fechaInicio) {
    // Calcular días del período
    const diasPeriodo = Math.ceil((fechaFin.getTime() - fechaInicio.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return diasPeriodo;
  }
  
  // Si el empleado ingresó después del fin del período, no trabajó nada
  if (fechaIngreso > fechaFin) {
    return 0;
  }
  
  // Si ingresó durante el período, calcular días proporcionales
  const diasTrabajados = Math.ceil((fechaFin.getTime() - fechaIngreso.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diasTrabajados;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth guard: verify caller is admin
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


    console.log('Starting payroll generation for 2025-2026...');

    // Get all active employees
    const { data: employees, error: empError } = await supabase
      .from('employees')
      .select('*')
      .eq('activo', true)
      .eq('sin_nomina', false);

    if (empError) throw empError;

    if (!employees || employees.length === 0) {
      return new Response(
        JSON.stringify({ error: 'No active employees found' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    console.log(`Found ${employees.length} active employees`);

    // Get parameters from request body
    const requestData = await req.json().catch(() => ({}));
    // Default: generate payrolls 6 months ahead from current date (12 quincenas)
    const monthsAhead = requestData.monthsAhead ?? 6;
    
    // Generate periods from current date to X months ahead
    const periods: string[] = [];
    const startDate = new Date();
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + monthsAhead);
    
    console.log(`Generating payrolls from ${startDate.toISOString()} to ${endDate.toISOString()} (${monthsAhead} months ahead)`);

    let currentYear = startDate.getFullYear();
    let currentMonth = startDate.getMonth() + 1;
    let currentQuincena = startDate.getDate() <= 15 ? 1 : 2;

    while (new Date(currentYear, currentMonth - 1, currentQuincena === 1 ? 1 : 16) <= endDate) {
      const period = `${currentYear}-${String(currentMonth).padStart(2, '0')}-Q${currentQuincena}`;
      periods.push(period);

      // Move to next quincena
      if (currentQuincena === 1) {
        currentQuincena = 2;
      } else {
        currentQuincena = 1;
        currentMonth++;
        if (currentMonth > 12) {
          currentMonth = 1;
          currentYear++;
        }
      }
    }

    console.log(`Generated ${periods.length} periods to process`);

    let processedCount = 0;
    let skippedCount = 0;
    let newEmployeesAdded = 0;

    for (const period of periods) {
      console.log(`Processing period: ${period}`);

      // Parse period first to get dates
      const [year, month, q] = period.split('-');
      const yearNum = parseInt(year);
      const monthNum = parseInt(month);
      const quincena = parseInt(q.replace('Q', ''));

      // Calculate dates
      let fechaInicio: Date;
      let fechaFin: Date;

      if (quincena === 1) {
        fechaInicio = new Date(yearNum, monthNum - 1, 1);
        fechaFin = new Date(yearNum, monthNum - 1, 15);
      } else {
        fechaInicio = new Date(yearNum, monthNum - 1, 16);
        fechaFin = new Date(yearNum, monthNum, 0);
      }

      const fechaInicioStr = fechaInicio.toISOString().split('T')[0];
      const fechaFinStr = fechaFin.toISOString().split('T')[0];

      // Check if payroll already exists for this period
      const { data: existingPayroll } = await supabase
        .from('payroll')
        .select('id, employee_id')
        .eq('periodo', period);

      const existingEmployeeIds = new Set((existingPayroll || []).map(p => p.employee_id));
      
      // Filter employees that need payroll for this period
      // Include employees who started on or before the end of the period AND don't have payroll yet
      const employeesForPeriod = employees.filter((emp: Employee) => {
        const fechaIngreso = parseDateSafe(emp.fecha_ingreso);
        // El empleado debe haber ingresado antes o durante el período
        const ingresoAntesDeFinPeriodo = fechaIngreso <= fechaFin;
        // Y no debe tener ya nómina para este período
        const noTieneNomina = !existingEmployeeIds.has(emp.id);

        // Para empleados temporales: no generar nómina si la quincena empieza después de la fecha fin del contrato
        let dentroDeContrato = true;
        if (emp.tipo_contratacion === 'temporal' && emp.fecha_fin_contrato) {
          const fechaFinContrato = parseDateSafe(emp.fecha_fin_contrato);
          dentroDeContrato = fechaInicio <= fechaFinContrato;
          if (!dentroDeContrato) {
          }
        }

        if (ingresoAntesDeFinPeriodo && noTieneNomina && dentroDeContrato) {
        }

        return ingresoAntesDeFinPeriodo && noTieneNomina && dentroDeContrato;
      });

      if (employeesForPeriod.length === 0) {
        console.log(`No new employees to add for ${period}, skipping...`);
        skippedCount++;
        continue;
      }

      console.log(`Found ${employeesForPeriod.length} employees to process for ${period}`);

      // Load novedades for the period
      // First, get all deductions to identify advances with linked returns
      const { data: allDeductionsWithAdvanceLink } = await supabase
        .from('deductions')
        .select('advance_id')
        .not('advance_id', 'is', null);
      
      const adelantosConDevolucion = new Set((allDeductionsWithAdvanceLink || []).map(d => d.advance_id));

      const [adelantosRes, descuentosRes, bonosRes] = await Promise.all([
        supabase
          .from('advances')
          .select('*')
          .gte('fecha', fechaInicioStr)
          .lte('fecha', fechaFinStr)
          .eq('aplicado_en_quincena', false).or("metodo_entrega.is.null,metodo_entrega.neq.efectivo"),
        supabase
          .from('deductions')
          .select('*')
          .gte('fecha', fechaInicioStr)
          .lte('fecha', fechaFinStr)
          .eq('aplicado', false),
        supabase
          .from('bonuses')
          .select('*')
          .gte('fecha', fechaInicioStr)
          .lte('fecha', fechaFinStr)
          .eq('aplicado', false),
      ]);

      if (adelantosRes.error) throw adelantosRes.error;
      if (descuentosRes.error) throw descuentosRes.error;
      if (bonosRes.error) throw bonosRes.error;

      // Filter out advances that have linked returns (they shouldn't count)
      const adelantosFiltrados = (adelantosRes.data || []).filter(
        a => !adelantosConDevolucion.has(a.id)
      );

      // Group novedades by employee
      const adelantosPorEmpleado: Record<string, number> = {};
      adelantosFiltrados.forEach((a) => {
        adelantosPorEmpleado[a.employee_id] = (adelantosPorEmpleado[a.employee_id] || 0) + Number(a.monto);
      });

      const descuentosPorEmpleado: Record<string, number> = {};
      (descuentosRes.data || []).forEach((d) => {
        descuentosPorEmpleado[d.employee_id] = (descuentosPorEmpleado[d.employee_id] || 0) + Number(d.monto);
      });

      // Separate regular bonuses from compensation extras
      const bonosPorEmpleado: Record<string, number> = {};
      const compensacionesPorEmpleado: Record<string, number> = {};
      (bonosRes.data || []).forEach((b) => {
        if (b.concepto?.startsWith('[COMPENSACIÓN]') || b.concepto?.startsWith('[VACACIONES]')) {
          compensacionesPorEmpleado[b.employee_id] = (compensacionesPorEmpleado[b.employee_id] || 0) + Number(b.monto);
        } else {
          bonosPorEmpleado[b.employee_id] = (bonosPorEmpleado[b.employee_id] || 0) + Number(b.monto);
        }
      });

      const esUltimaQuincena = quincena === 2;
      const esQuincenaAguinaldo = isAguinaldoPeriod(period);

      // Obtener ajustes salariales APROBADOS vigentes para este período
      // Solo considerar ajustes cuya fecha de aplicación sea <= fecha de inicio del período
      const { data: salaryAdjustments } = await supabase
        .from('salary_history')
        .select('*')
        .eq('estado', 'aprobado')
        .lte('fecha', fechaInicioStr)
        .order('fecha', { ascending: false });

      // Agrupar ajustes por empleado (solo el más reciente aprobado antes del período)
      const ajustesPorEmpleado: Record<string, any> = {};
      if (salaryAdjustments) {
        salaryAdjustments.forEach((adj) => {
          if (!ajustesPorEmpleado[adj.employee_id]) {
            ajustesPorEmpleado[adj.employee_id] = adj;
          }
        });
      }

      // Query absences for this period to deduct from dias_trabajados
      const { data: absenceRecords } = await supabase
        .from('attendance_records')
        .select('employee_id, recorded_at')
        .eq('type', 'ausencia')
        .gte('recorded_at', `${fechaInicioStr}T00:00:00`)
        .lte('recorded_at', `${fechaFinStr}T23:59:59`);

      // Count absences per employee
      const absencesByEmployee: Record<string, number> = {};
      (absenceRecords || []).forEach((r: any) => {
        absencesByEmployee[r.employee_id] = (absencesByEmployee[r.employee_id] || 0) + 1;
      });

      // Create payroll data only for employees that need it
      const payrollData = employeesForPeriod.map((emp: Employee) => {
        const fechaIngreso = parseDateSafe(emp.fecha_ingreso);

        // Para empleados temporales, usar fecha_fin_contrato como fin efectivo si cae dentro del período
        let fechaFinEfectiva = fechaFin;
        if (emp.tipo_contratacion === 'temporal' && emp.fecha_fin_contrato) {
          const fechaFinContrato = parseDateSafe(emp.fecha_fin_contrato);
          if (fechaFinContrato < fechaFin) {
            fechaFinEfectiva = fechaFinContrato;
          }
        }

        // Calcular días trabajados proporcionales (by hire date and contract end)
        let diasTrabajados = calcularDiasTrabajados(fechaIngreso, fechaInicio, fechaFinEfectiva);
        const diasPeriodo = Math.ceil((fechaFin.getTime() - fechaInicio.getTime()) / (1000 * 60 * 60 * 24)) + 1;

        // Deduct absences
        const ausencias = absencesByEmployee[emp.id] || 0;
        if (ausencias > 0) {
          diasTrabajados = Math.max(0, diasTrabajados - ausencias);
        }


        // Determinar salario y bonos vigentes
        let salarioMensual = emp.salario_mensual;
        let bonoPuntualidad = emp.bono_puntualidad || 0;
        let bonoProductividad = emp.bono_productividad || 0;

        // Si hay un ajuste salarial vigente para este empleado, usar esos valores
        // El ajuste ya está filtrado para que su fecha sea <= fecha_inicio del período
        const ajusteVigente = ajustesPorEmpleado[emp.id];
        if (ajusteVigente) {
          salarioMensual = ajusteVigente.salario_nuevo;
          bonoPuntualidad = ajusteVigente.bono_puntualidad_nuevo || 0;
          bonoProductividad = ajusteVigente.bono_productividad_nuevo || 0;
        }

        // Calcular salario proporcional a los días trabajados
        const salarioDiario = salarioMensual / 30;
        const salarioQuincenalCompleto = salarioMensual / 2;
        
        // Si trabajó todos los días del período, pago completo; si no, proporcional (redondeado a entero)
        const salarioQuincenal = diasTrabajados >= diasPeriodo 
          ? Math.round(salarioQuincenalCompleto) 
          : Math.round(salarioDiario * diasTrabajados);
        
        // Calcular bonos - solo proporcional si el empleado ingresó durante el mes actual.
        // Se guardan por separado en payroll para que el detalle histórico muestre los montos de entonces.
        let bonoPuntMonto = 0;
        let bonoProdMonto = 0;
        if (esUltimaQuincena) {
          const inicioMes = new Date(yearNum, monthNum - 1, 1);
          const finMes = new Date(yearNum, monthNum, 0);
          const diasDelMes = finMes.getDate(); // días totales del mes
          
          // Verificar si el empleado ingresó durante este mes
          const ingresoEnEsteMes = fechaIngreso >= inicioMes && fechaIngreso <= finMes;
          
          if (ingresoEnEsteMes) {
            // Empleado nuevo: calcular proporcional por días trabajados en el mes
            const diasTrabajadosEnMes = calcularDiasTrabajados(fechaIngreso, inicioMes, finMes);
            bonoPuntMonto = Math.round((bonoPuntualidad / 30) * diasTrabajadosEnMes);
            bonoProdMonto = Math.round((bonoProductividad / 30) * diasTrabajadosEnMes);
          } else {
            // Empleado existente: bono completo
            bonoPuntMonto = bonoPuntualidad;
            bonoProdMonto = bonoProductividad;
          }
        }
        const bonosBase = bonoPuntMonto + bonoProdMonto;
        
        const adelantos = adelantosPorEmpleado[emp.id] || 0;
        const descuentos = descuentosPorEmpleado[emp.id] || 0;
        // Regular bonuses only in second fortnight, compensation extras in any fortnight
        const bonosNovedades = esUltimaQuincena ? (bonosPorEmpleado[emp.id] || 0) : 0;
        const compensacionesExtras = compensacionesPorEmpleado[emp.id] || 0;
        const totalBonos = bonosBase + bonosNovedades + compensacionesExtras;

        // El aguinaldo va en la primera quincena de diciembre (desde 2026)
        let aguinaldo = 0;
        if (esQuincenaAguinaldo) {
          aguinaldo = annualAguinaldo(salarioMensual, emp.fecha_ingreso, yearNum, emp.fecha_fin_contrato);
        }

        const totalPagar = salarioQuincenal + totalBonos + aguinaldo - descuentos - adelantos;


        return {
          employee_id: emp.id,
          periodo: period,
          fecha_inicio: fechaInicioStr,
          fecha_fin: fechaFinStr,
          dias_trabajados: diasTrabajados,
          salario_quincenal_calculado: salarioQuincenal,
          bono_puntualidad_monto: bonoPuntMonto,
          bono_productividad_monto: bonoProdMonto,
          bonos: totalBonos,
          descuentos: descuentos,
          adelantos: adelantos,
          aguinaldo: aguinaldo,
          aguinaldo_pagado: false,
          total_pagar: totalPagar,
          pagado: false,
        };
      });

      // Insert payroll
      const { error: insertError } = await supabase
        .from('payroll')
        .insert(payrollData);

      if (insertError) {
        console.error(`Error inserting payroll for ${period}:`, insertError);
        throw insertError;
      }

      newEmployeesAdded += payrollData.length;

      // Mark ALL novedades in this period as applied (not just for new employees)
      // This ensures novedades are always properly marked regardless of when they were created
      const allEmployeeIds = employees.map((e: Employee) => e.id);
      
      // Mark advances as applied (only those without linked returns)
      const adelantosToMark = adelantosFiltrados.filter(a => allEmployeeIds.includes(a.employee_id));
      if (adelantosToMark.length > 0) {
        await supabase
          .from('advances')
          .update({ aplicado_en_quincena: true })
          .in('id', adelantosToMark.map((a) => a.id));
      }

      const descuentosToMark = (descuentosRes.data || []).filter(d => allEmployeeIds.includes(d.employee_id));
      if (descuentosToMark.length > 0) {
        await supabase
          .from('deductions')
          .update({ aplicado: true })
          .in('id', descuentosToMark.map((d) => d.id));
      }

      // Mark bonuses as applied: regular bonuses only in second fortnight, compensation extras always
      const bonosToMark = (bonosRes.data || []).filter(b => {
        if (!allEmployeeIds.includes(b.employee_id)) return false;
        // Compensation extras and vacation premiums are applied in any fortnight
        if (b.concepto?.startsWith('[COMPENSACIÓN]') || b.concepto?.startsWith('[VACACIONES]')) return true;
        // Regular bonuses only in second fortnight
        return esUltimaQuincena;
      });
      if (bonosToMark.length > 0) {
        await supabase
          .from('bonuses')
          .update({ aplicado: true })
          .in('id', bonosToMark.map((b) => b.id));
      }

      processedCount++;
      console.log(`Successfully created payroll for ${period} with ${payrollData.length} employees`);
    }

    // ============================================================
    // RECALCULATE existing unpaid payrolls (advances, deductions, bonuses)
    // ============================================================
    console.log('Starting recalculation of existing unpaid payrolls...');
    let recalculatedCount = 0;

    // Get ALL unpaid payrolls
    const { data: unpaidPayrolls, error: unpaidError } = await supabase
      .from('payroll')
      .select('id, employee_id, periodo, fecha_inicio, fecha_fin, salario_quincenal_calculado, bono_puntualidad_excluido, bono_productividad_excluido, bono_puntualidad_descuento_pct, bono_productividad_descuento_pct, aguinaldo, aguinaldo_pagado')
      .eq('pagado', false);

    if (unpaidError) {
      console.error('Error fetching unpaid payrolls:', unpaidError);
    } else if (unpaidPayrolls && unpaidPayrolls.length > 0) {
      // Get all deductions linked to advances (for exclusion)
      const { data: allDevolucionLinks } = await supabase
        .from('deductions')
        .select('advance_id')
        .not('advance_id', 'is', null);
      const advancesWithReturn = new Set((allDevolucionLinks || []).map(d => d.advance_id));

      // Group unpaid payrolls by period for batch queries
      const periodGroups: Record<string, typeof unpaidPayrolls> = {};
      for (const p of unpaidPayrolls) {
        if (!periodGroups[p.periodo]) periodGroups[p.periodo] = [];
        periodGroups[p.periodo].push(p);
      }

      for (const [periodo, payrollsInPeriod] of Object.entries(periodGroups)) {
        const sample = payrollsInPeriod[0];
        const fechaInicioStr = sample.fecha_inicio;
        const fechaFinStr = sample.fecha_fin;
        const [, , q] = periodo.split('-');
        const quincena = parseInt(q.replace('Q', ''));
        const esQ2 = quincena === 2;
        const esQuincenaAguinaldo = isAguinaldoPeriod(periodo);
        // Si el aguinaldo del año ya quedó en la otra quincena de diciembre (pagada o por separado), no se repite aquí.
        const aguinaldoEnOtraQuincena = new Set<string>();
        if (esQuincenaAguinaldo) {
          const otra = `${periodo.slice(0, 8)}Q${esQ2 ? 1 : 2}`;
          const { data: otros } = await supabase.from('payroll').select('employee_id').eq('periodo', otra).gt('aguinaldo', 0);
          (otros || []).forEach((o: any) => aguinaldoEnOtraQuincena.add(o.employee_id));
        }

        // Fetch ALL novedades + absences for this period
        const [advRes, dedRes, bonRes, absRes] = await Promise.all([
          supabase.from('advances').select('id, employee_id, monto')
            .gte('fecha', fechaInicioStr).lte('fecha', fechaFinStr),
          supabase.from('deductions').select('employee_id, monto, advance_id')
            .gte('fecha', fechaInicioStr).lte('fecha', fechaFinStr),
          supabase.from('bonuses').select('employee_id, monto, concepto')
            .gte('fecha', fechaInicioStr).lte('fecha', fechaFinStr),
          supabase.from('attendance_records').select('employee_id')
            .eq('type', 'ausencia')
            .gte('recorded_at', `${fechaInicioStr}T00:00:00`)
            .lte('recorded_at', `${fechaFinStr}T23:59:59`),
        ]);

        // Count absences per employee
        const empAbsences: Record<string, number> = {};
        (absRes.data || []).forEach((r: any) => {
          empAbsences[r.employee_id] = (empAbsences[r.employee_id] || 0) + 1;
        });

        // Build per-employee totals
        const empAdvances: Record<string, number> = {};
        (advRes.data || []).forEach(a => {
          if (!advancesWithReturn.has(a.id)) {
            empAdvances[a.employee_id] = (empAdvances[a.employee_id] || 0) + Number(a.monto);
          }
        });

        const empDeductions: Record<string, number> = {};
        (dedRes.data || []).forEach(d => {
          empDeductions[d.employee_id] = (empDeductions[d.employee_id] || 0) + Number(d.monto);
        });

        const empBonusesRegular: Record<string, number> = {};
        const empBonusesComp: Record<string, number> = {};
        (bonRes.data || []).forEach(b => {
          if (b.concepto?.startsWith('[COMPENSACIÓN]') || b.concepto?.startsWith('[VACACIONES]')) {
            empBonusesComp[b.employee_id] = (empBonusesComp[b.employee_id] || 0) + Number(b.monto);
          } else {
            empBonusesRegular[b.employee_id] = (empBonusesRegular[b.employee_id] || 0) + Number(b.monto);
          }
        });

        // Get employee data for Q2 bonuses AND salary recalculation
        const employeeIds = [...new Set(payrollsInPeriod.map(p => p.employee_id))];
        const { data: empData } = await supabase
          .from('employees')
          .select('id, bono_puntualidad, bono_productividad, salario_mensual, fecha_ingreso, fecha_fin_contrato')
          .in('id', employeeIds);
        const empMap: Record<string, any> = {};
        (empData || []).forEach(e => { empMap[e.id] = e; });

        // Parse period dates for dias_trabajados calculation
        const [pYear, pMonth] = periodo.split('-').map(Number);
        const periodStart = esQ2
          ? new Date(pYear, pMonth - 1, 16)
          : new Date(pYear, pMonth - 1, 1);
        const periodEnd = esQ2
          ? new Date(pYear, pMonth, 0)
          : new Date(pYear, pMonth - 1, 15);

        // Update each payroll
        for (const payroll of payrollsInPeriod) {
          const emp = empMap[payroll.employee_id];
          if (!emp) continue;

          const adelantos = empAdvances[payroll.employee_id] || 0;
          const descuentos = empDeductions[payroll.employee_id] || 0;

          // Recalculate dias_trabajados and salario based on absences
          const fechaIngreso = parseDateSafe(emp.fecha_ingreso);
          const diasPeriodo = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;
          let diasTrabajados = calcularDiasTrabajados(fechaIngreso, periodStart, periodEnd);
          const ausencias = empAbsences[payroll.employee_id] || 0;
          if (ausencias > 0) {
            diasTrabajados = Math.max(0, diasTrabajados - ausencias);
          }

          const salarioDiario = emp.salario_mensual / 30;
          const salarioQuincenalCompleto = emp.salario_mensual / 2;
          const salarioQuincenal = diasTrabajados >= diasPeriodo
            ? Math.round(salarioQuincenalCompleto)
            : Math.round(salarioDiario * diasTrabajados);

          // Calculate full bonuses (unadjusted - for display)
          let bonosBaseFull = 0;
          // Calculate adjusted bonuses (with exclusions - for total_pagar)
          let bonosBaseAdjusted = 0;
          let bPunt = 0;
          let bProd = 0;
          if (esQ2) {
            bPunt = emp.bono_puntualidad || 0;
            bProd = emp.bono_productividad || 0;

            // Si el empleado ingresó durante este mes, aplicar proporcionalidad sobre los bonos
            const inicioMes = new Date(pYear, pMonth - 1, 1);
            const finMes = new Date(pYear, pMonth, 0);
            const ingresoEnEsteMes = fechaIngreso >= inicioMes && fechaIngreso <= finMes;
            if (ingresoEnEsteMes) {
              const diasTrabajadosEnMes = calcularDiasTrabajados(fechaIngreso, inicioMes, finMes);
              bPunt = Math.round((bPunt / 30) * diasTrabajadosEnMes);
              bProd = Math.round((bProd / 30) * diasTrabajadosEnMes);
            }

            bonosBaseFull = bPunt + bProd;

            // Apply exclusion/discount for total calculation only
            let adjPunt = bPunt;
            let adjProd = bProd;
            if (payroll.bono_puntualidad_excluido) {
              adjPunt = 0;
            } else if (payroll.bono_puntualidad_descuento_pct < 100) {
              adjPunt = Math.round(bPunt * payroll.bono_puntualidad_descuento_pct / 100);
            }
            if (payroll.bono_productividad_excluido) {
              adjProd = 0;
            } else if (payroll.bono_productividad_descuento_pct < 100) {
              adjProd = Math.round(bProd * payroll.bono_productividad_descuento_pct / 100);
            }
            bonosBaseAdjusted = adjPunt + adjProd;
          }

          const bonosNovedades = esQ2 ? (empBonusesRegular[payroll.employee_id] || 0) : 0;
          const compensaciones = empBonusesComp[payroll.employee_id] || 0;
          // bonos stores FULL unadjusted amount (for display)
          const totalBonos = bonosBaseFull + bonosNovedades + compensaciones;
          // total_pagar uses adjusted bonuses (with exclusions applied)
          const aguinaldo = esQuincenaAguinaldo && !payroll.aguinaldo_pagado && !aguinaldoEnOtraQuincena.has(payroll.employee_id)
            ? annualAguinaldo(emp.salario_mensual, emp.fecha_ingreso, pYear, emp.fecha_fin_contrato)
            : Number(payroll.aguinaldo || 0);
          const totalPagar = salarioQuincenal + bonosBaseAdjusted + bonosNovedades + compensaciones - descuentos - adelantos
            + pendingAguinaldo({ aguinaldo, aguinaldo_pagado: payroll.aguinaldo_pagado });

          // Update payroll with recalculated values (persist montos de bonos del período)
          const { error: updErr } = await supabase
            .from('payroll')
            .update({
              dias_trabajados: diasTrabajados,
              salario_quincenal_calculado: salarioQuincenal,
              bono_puntualidad_monto: esQ2 ? bPunt : 0,
              bono_productividad_monto: esQ2 ? bProd : 0,
              bonos: totalBonos,
              descuentos,
              adelantos,
              aguinaldo,
              total_pagar: totalPagar,
            })
            .eq('id', payroll.id);

          if (updErr) {
            console.error(`Error recalculating payroll ${payroll.id}:`, updErr);
          } else {
            recalculatedCount++;
          }
        }
      }
    }

    console.log(`Recalculated ${recalculatedCount} unpaid payrolls`);

    const result = {
      success: true,
      message: `Payroll generation completed`,
      totalPeriods: periods.length,
      processed: processedCount,
      skipped: skippedCount,
      newEmployeesAdded: newEmployeesAdded,
      recalculated: recalculatedCount,
      totalActiveEmployees: employees.length,
    };

    console.log('Final result:', result);

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    console.error('Error generating payrolls:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
