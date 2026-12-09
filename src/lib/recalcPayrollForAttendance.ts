import { supabase } from '@/integrations/supabase/client';

/**
 * Revalida la nómina en curso (no pagada) que contiene la fecha indicada
 * después de cualquier cambio de asistencia (alta, edición o eliminación).
 * Usa 'absence_cleared', que recalcula días trabajados reales
 * (ausencias, vacaciones, permisos, feriados, ingreso y fin de contrato).
 */
export async function recalcPayrollForAttendance(employeeId: string, dateStr: string) {
  try {
    await supabase.functions.invoke('update-payroll-after-change', {
      body: { changeType: 'absence_cleared', employeeId, changeDate: dateStr },
    });
    // Segundo paso: recalcular el total con bonos (y sus exclusiones), compensaciones,
    // descuentos y adelantos del periodo sobre el salario ya actualizado.
    await supabase.functions.invoke('update-payroll-after-change', {
      body: { changeType: 'deduction', employeeId, changeDate: dateStr },
    });
  } catch (e) {
    console.error('Error recalculando nómina tras cambio de asistencia:', e);
  }
}
