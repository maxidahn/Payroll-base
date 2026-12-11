import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.81.1';
import { annualAguinaldo, isAguinaldoPeriod } from '../_shared/aguinaldo.ts';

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

    const currentYear = new Date().getFullYear();
    console.log(`Starting yearly payroll generation for ${currentYear}...`);

    // Get all active employees
    const { data: employees, error: empError } = await supabase
      .from('employees')
      .select('*')
      .eq('activo', true)
      .eq('sin_nomina', false);

    if (empError) throw empError;

    if (!employees || employees.length === 0) {
      console.log('No active employees found');
      return new Response(
        JSON.stringify({ success: true, message: 'No active employees to process' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    console.log(`Found ${employees.length} active employees`);

    // Generate all periods for the current year
    const periods: string[] = [];
    for (let month = 1; month <= 12; month++) {
      periods.push(`${currentYear}-${String(month).padStart(2, '0')}-Q1`);
      periods.push(`${currentYear}-${String(month).padStart(2, '0')}-Q2`);
    }

    console.log(`Generated ${periods.length} periods for ${currentYear}`);

    let processedCount = 0;
    let skippedCount = 0;

    for (const period of periods) {
      console.log(`Processing period: ${period}`);

      // Check if payroll already exists for this period
      const { data: existingPayroll } = await supabase
        .from('payroll')
        .select('id')
        .eq('periodo', period)
        .limit(1);

      if (existingPayroll && existingPayroll.length > 0) {
        console.log(`Payroll already exists for ${period}, skipping...`);
        skippedCount++;
        continue;
      }

      // Parse period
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

      // Load novedades for the period (none should exist for future periods)
      const [adelantosRes, descuentosRes, bonosRes] = await Promise.all([
        supabase
          .from('advances')
          .select('*')
          .gte('fecha', fechaInicioStr)
          .lte('fecha', fechaFinStr)
          .eq('aplicado_en_quincena', false),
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

      // Group novedades by employee
      const adelantosPorEmpleado: Record<string, number> = {};
      (adelantosRes.data || []).forEach((a) => {
        adelantosPorEmpleado[a.employee_id] = (adelantosPorEmpleado[a.employee_id] || 0) + Number(a.monto);
      });

      const descuentosPorEmpleado: Record<string, number> = {};
      (descuentosRes.data || []).forEach((d) => {
        descuentosPorEmpleado[d.employee_id] = (descuentosPorEmpleado[d.employee_id] || 0) + Number(d.monto);
      });

      const bonosPorEmpleado: Record<string, number> = {};
      (bonosRes.data || []).forEach((b) => {
        bonosPorEmpleado[b.employee_id] = (bonosPorEmpleado[b.employee_id] || 0) + Number(b.monto);
      });

      const esUltimaQuincena = quincena === 2;

      const diasPeriodo = Math.round(
        (fechaFin.getTime() - fechaInicio.getTime()) / (1000 * 60 * 60 * 24)
      ) + 1;

      // Empleados temporales: excluir períodos que empiezan después del fin de contrato
      const employeesForPeriod = employees.filter((emp: any) => {
        if (!emp.fecha_fin_contrato) return true;
        return fechaInicioStr <= emp.fecha_fin_contrato;
      });

      if (employeesForPeriod.length === 0) {
        console.log(`No employees within contract for ${period}, skipping...`);
        skippedCount++;
        continue;
      }

      // Create payroll data only for active employees
      const payrollData = employeesForPeriod.map((emp: any) => {
        // Días efectivos: recortados por la fecha de fin de contrato (temporales)
        let diasTrabajados = diasPeriodo;
        if (emp.fecha_fin_contrato && emp.fecha_fin_contrato < fechaFinStr) {
          const [fy, fm, fd] = String(emp.fecha_fin_contrato).split('-').map(Number);
          const finContrato = new Date(fy, fm - 1, fd);
          diasTrabajados = Math.max(
            0,
            Math.round((finContrato.getTime() - fechaInicio.getTime()) / (1000 * 60 * 60 * 24)) + 1
          );
        }

        const salarioDiario = emp.salario_mensual / 30;
        const salarioQuincenal = diasTrabajados >= diasPeriodo
          ? Math.round(emp.salario_mensual / 2)
          : Math.round(salarioDiario * diasTrabajados);

        // Los bonos base solo se pagan en segundas quincenas
        const bonosBase = esUltimaQuincena 
          ? (emp.bono_productividad || 0) + (emp.bono_puntualidad || 0)
          : 0;
        
        const adelantos = adelantosPorEmpleado[emp.id] || 0;
        const descuentos = descuentosPorEmpleado[emp.id] || 0;
        const bonosNovedades = esUltimaQuincena ? (bonosPorEmpleado[emp.id] || 0) : 0;
        const totalBonos = bonosBase + bonosNovedades;
        const aguinaldo = isAguinaldoPeriod(period)
          ? annualAguinaldo(emp.salario_mensual, emp.fecha_ingreso, yearNum, emp.fecha_fin_contrato)
          : 0;

        return {
          employee_id: emp.id,
          periodo: period,
          fecha_inicio: fechaInicioStr,
          fecha_fin: fechaFinStr,
          dias_trabajados: diasTrabajados,
          salario_quincenal_calculado: salarioQuincenal,
          bonos: totalBonos,
          descuentos: descuentos,
          adelantos: adelantos,
          aguinaldo,
          aguinaldo_pagado: false,
          total_pagar: salarioQuincenal + totalBonos + aguinaldo - descuentos - adelantos,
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

      // Mark novedades as applied
      if (adelantosRes.data && adelantosRes.data.length > 0) {
        await supabase
          .from('advances')
          .update({ aplicado_en_quincena: true })
          .in('id', adelantosRes.data.map((a) => a.id));
      }

      if (descuentosRes.data && descuentosRes.data.length > 0) {
        await supabase
          .from('deductions')
          .update({ aplicado: true })
          .in('id', descuentosRes.data.map((d) => d.id));
      }

      if (esUltimaQuincena && bonosRes.data && bonosRes.data.length > 0) {
        await supabase
          .from('bonuses')
          .update({ aplicado: true })
          .in('id', bonosRes.data.map((b) => b.id));
      }

      processedCount++;
      console.log(`Successfully created payroll for ${period}`);
    }

    const result = {
      success: true,
      message: `Yearly payroll generation completed for ${currentYear}`,
      year: currentYear,
      totalPeriods: periods.length,
      processed: processedCount,
      skipped: skippedCount,
      employees: employees.length,
    };

    console.log('Final result:', result);

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    console.error('Error generating yearly payrolls:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
