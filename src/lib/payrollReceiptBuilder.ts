import { omitirIncidencias, incidenciasDesdePorSucursal } from '@/lib/receiptIncidents';
import { supabase } from '@/integrations/supabase/client';
import { getHolidayDates } from '@/lib/holidays';

export interface NovedadDetail {
  concepto: string;
  monto: number;
  fecha: string;
}

export interface ReceiptNovedades {
  advances: NovedadDetail[];
  deductions: NovedadDetail[];
  compensations: NovedadDetail[];
}

export interface AttendanceIncident {
  fecha: string;
  tipo: 'retardo' | 'inasistencia' | 'vacaciones';
  detalle?: string;
  montoDescontado?: number;
}

interface ReceiptSourceItem {
  employee_id: string;
  periodo: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias_trabajados?: number | null;
  salario_quincenal_calculado?: number | null;
  employees?: {
    sucursal?: string | null;
    asistencia_requerida?: boolean | null;
  } | null;
}

const DAY_MAP_PRINT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/**
 * Construye los mapas de novedades (adelantos/deducciones/compensaciones) e
 * incidencias de asistencia usados por los recibos de nómina.
 * Se reconstruye siempre con los datos reales del periodo consultado.
 */
export const buildReceiptMaps = async (
  items: ReceiptSourceItem[],
  periodo: string,
): Promise<{
  novedadesMap: Record<string, ReceiptNovedades>;
  incidentsMap: Record<string, AttendanceIncident[]>;
}> => {
  const novedadesMap: Record<string, ReceiptNovedades> = {};
  const incidentsMap: Record<string, AttendanceIncident[]> = {};

  const monthPrefix = periodo.substring(0, 7);
  const monthStart = `${monthPrefix}-01`;
  const monthEndDate = new Date(parseInt(monthPrefix.split('-')[0]), parseInt(monthPrefix.split('-')[1]), 0);
  const monthEnd = `${monthPrefix}-${String(monthEndDate.getDate()).padStart(2, '0')}`;
  const holidayDates = await getHolidayDates();

  await Promise.all(items.map(async (item) => {
    const [advRes, dedRes, compRes, lateRes, allEntriesRes, approvedAbsencesRes, vacationsRes, empScheduleRes] = await Promise.all([
      supabase.from('advances').select('monto, fecha, motivo').eq('employee_id', item.employee_id).gte('fecha', item.fecha_inicio).lte('fecha', item.fecha_fin),
      supabase.from('deductions').select('monto, fecha, concepto').eq('employee_id', item.employee_id).gte('fecha', item.fecha_inicio).lte('fecha', item.fecha_fin),
      supabase.from('bonuses').select('monto, fecha, concepto').eq('employee_id', item.employee_id).gte('fecha', item.fecha_inicio).lte('fecha', item.fecha_fin).or('concepto.ilike.[COMPENSACIÓN]%,concepto.ilike.[VACACIONES]%'),
      supabase.from('attendance_records').select('recorded_at, is_late, employees(hora_entrada)').eq('employee_id', item.employee_id).eq('type', 'entrada').eq('is_late', true).gte('recorded_at', `${monthStart}T00:00:00`).lte('recorded_at', `${monthEnd}T23:59:59`),
      supabase.from('attendance_records').select('recorded_at').eq('employee_id', item.employee_id).eq('type', 'entrada').gte('recorded_at', `${item.fecha_inicio}T00:00:00`).lte('recorded_at', `${item.fecha_fin}T23:59:59`),
      supabase.from('employee_requests').select('details, type').eq('employee_id', item.employee_id).in('type', ['justified_absence', 'absence', 'permission', 'license']).eq('status', 'aprobado'),
      supabase.from('vacations').select('fecha_inicio, fecha_fin').eq('employee_id', item.employee_id).eq('estado', 'aprobado').lte('fecha_inicio', item.fecha_fin).gte('fecha_fin', item.fecha_inicio),
      supabase.from('employees').select('horarios_por_dia, salario_mensual, fecha_ingreso').eq('id', item.employee_id).single(),
    ]);

    const advances = (advRes.data || []).map(a => ({ concepto: a.motivo || 'Adelanto', monto: Number(a.monto), fecha: a.fecha }));
    const deductions = (dedRes.data || []).map(d => ({ concepto: d.concepto, monto: Number(d.monto), fecha: d.fecha }));
    const compensations = (compRes.data || []).map(c => ({ concepto: c.concepto, monto: Number(c.monto), fecha: c.fecha }));
    if (advances.length > 0 || deductions.length > 0 || compensations.length > 0) {
      novedadesMap[item.employee_id] = { advances, deductions, compensations };
    }

    const incidenciasDesde = await incidenciasDesdePorSucursal();
    const skipIncidents = omitirIncidencias(item.fecha_inicio, incidenciasDesde[item.employees?.sucursal || ''], item.employees?.asistencia_requerida);

    const incidents: AttendanceIncident[] = [];
    const perDay = empScheduleRes.data?.horarios_por_dia as Record<string, { entrada?: string; salida?: string; activo?: boolean }> | null;
    const salarioDiario = (empScheduleRes.data?.salario_mensual || 0) / 30;

    if (!skipIncidents) {
      const excusedDates = new Set<string>();
      (approvedAbsencesRes.data || []).forEach((r: any) => {
        const d = r.details || {};
        if (d.fecha) excusedDates.add(d.fecha);
        if (d.fecha_inicio) {
          const fin = d.fecha_fin || d.fecha_inicio;
          const start = new Date(d.fecha_inicio + 'T12:00:00');
          const end = new Date(fin + 'T12:00:00');
          for (let dd = new Date(start); dd <= end; dd.setDate(dd.getDate() + 1)) {
            excusedDates.add(`${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`);
          }
        }
      });
      (vacationsRes.data || []).forEach((v: any) => {
        const start = new Date(v.fecha_inicio + 'T12:00:00');
        const end = new Date(v.fecha_fin + 'T12:00:00');
        for (let dd = new Date(start); dd <= end; dd.setDate(dd.getDate() + 1)) {
          excusedDates.add(`${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`);
        }
      });
      const vacationDays = new Set<string>();
      (vacationsRes.data || []).forEach((v: any) => {
        for (let dd = new Date(v.fecha_inicio + 'T12:00:00'); dd <= new Date(v.fecha_fin + 'T12:00:00'); dd.setDate(dd.getDate() + 1)) {
          vacationDays.add(`${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`);
        }
      });
      for (let dd = new Date(item.fecha_inicio + 'T12:00:00'); dd <= new Date(item.fecha_fin + 'T12:00:00'); dd.setDate(dd.getDate() + 1)) {
        const k = `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`;
        if (vacationDays.has(k) && dd.getDay() !== 0 && !holidayDates.has(k)) {
          incidents.push({ fecha: `${String(dd.getDate()).padStart(2, '0')}/${String(dd.getMonth() + 1).padStart(2, '0')}`, tipo: 'vacaciones' });
        }
      }
      holidayDates.forEach(h => excusedDates.add(h));

      const fechaIngresoStr = empScheduleRes.data?.fecha_ingreso as string | undefined;
      const fechaIngreso = fechaIngresoStr ? new Date(fechaIngresoStr + 'T12:00:00') : null;

      (lateRes.data || []).forEach((r: any) => {
        const recordedAt = new Date(r.recorded_at);
        if (fechaIngreso && recordedAt < fechaIngreso) return;
        const dayKey = `${recordedAt.getFullYear()}-${String(recordedAt.getMonth() + 1).padStart(2, '0')}-${String(recordedAt.getDate()).padStart(2, '0')}`;
        if (holidayDates.has(dayKey)) return;
        const timeStr = `${String(recordedAt.getHours()).padStart(2, '0')}:${String(recordedAt.getMinutes()).padStart(2, '0')}`;
        const dateStr = `${String(recordedAt.getDate()).padStart(2, '0')}/${String(recordedAt.getMonth() + 1).padStart(2, '0')}`;
        const horaEntrada = r.employees?.hora_entrada ? String(r.employees.hora_entrada).substring(0, 5) : '';
        const detalle = horaEntrada ? `Horario: ${horaEntrada}, Llegó: ${timeStr}` : `Llegó: ${timeStr}`;
        incidents.push({ fecha: dateStr, tipo: 'retardo', detalle });
      });

      const entryDates = new Set(
        (allEntriesRes.data || []).map((r: any) => {
          const d = new Date(r.recorded_at);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        })
      );
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      const periodStart = new Date(item.fecha_inicio + 'T12:00:00');
      const periodEnd = new Date(item.fecha_fin + 'T12:00:00');
      const effectiveStart = fechaIngreso && fechaIngreso > periodStart ? fechaIngreso : periodStart;
      const checkEnd = periodEnd > today ? today : periodEnd;

      const msPerDay = 1000 * 60 * 60 * 24;
      const diasEsperados = effectiveStart > periodEnd
        ? 0
        : Math.round((periodEnd.getTime() - effectiveStart.getTime()) / msPerDay) + 1;
      // Si la nómina ya pagó todos los días esperados, las "ausencias detectadas"
      // fueron justificadas/perdonadas → no se muestran como incidencia.
      const salarioEsperadoContrato = Math.round(salarioDiario * diasEsperados);
      const nominaCubrioTodo = (Number(item.dias_trabajados) || 0) >= diasEsperados
        || (diasEsperados > 0 && Math.round(Number(item.salario_quincenal_calculado) || 0) >= salarioEsperadoContrato);

      if (!nominaCubrioTodo) {
        for (let d = new Date(effectiveStart); d <= checkEnd; d.setDate(d.getDate() + 1)) {
          const dow = d.getDay();
          if (dow === 0) continue;
          if (perDay) {
            const dk = DAY_MAP_PRINT[dow];
            const ds = perDay[dk];
            if (!ds || ds.activo === false) continue;
          }
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          if (!entryDates.has(key) && !excusedDates.has(key)) {
            const dateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
            incidents.push({ fecha: dateStr, tipo: 'inasistencia', detalle: 'Sin registro de entrada', montoDescontado: Math.round(salarioDiario) });
          }
        }
      }
    }

    if (incidents.length > 0) {
      incidentsMap[item.employee_id] = incidents;
    }
  }));

  return { novedadesMap, incidentsMap };
};
