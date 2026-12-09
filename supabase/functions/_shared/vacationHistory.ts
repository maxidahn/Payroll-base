import type { VacationUsage } from './vacationBalance.ts';

/** Paginate the complete approved/pending history; a transport page must never truncate a balance. */
export async function readVacationHistory(client: any, employeeId?: string, selection = 'id, dias, fecha_inicio, estado') {
  const data: VacationUsage[] = [];
  for (let from = 0; ; from += 500) {
    let query = client.from('vacations').select(selection).order('fecha_inicio').order('id');
    if (employeeId) query = query.eq('employee_id', employeeId);
    else query = query.eq('employees.activo', true);
    const response = await query.range(from, from + 499);
    if (response.error) return { data: null, error: response.error };
    data.push(...(response.data || []));
    if ((response.data || []).length < 500) return { data, error: null };
  }
}