import { occurrencesBetween } from './calendarRecurrence';
import { calendarBranches } from './calendarBranches';

export type CalendarAlertEvent = {
  id: string;
  titulo: string;
  descripcion: string | null;
  hora: string | null;
  fecha: string;
  recurrencia: string;
  fecha_fin_recurrencia: string | null;
  recurrence_interval: number;
  sucursales: string[] | null;
  sucursal: string | null;
  alerta_lideres: boolean;
};

/**
 * Eventos con alerta que ocurren en `date` (YYYY-MM-DD) y aplican a la sucursal
 * del líder. Un evento sin sucursales aplica a todas.
 */
export function leaderAlertsForDate(
  events: CalendarAlertEvent[],
  date: string,
  branch: string | undefined,
): CalendarAlertEvent[] {
  return events.filter((ev) => {
    if (!ev.alerta_lideres) return false;
    const branches = calendarBranches(ev);
    if (branches.length > 0 && (!branch || !branches.includes(branch))) return false;
    return occurrencesBetween(ev, date, date).length > 0;
  });
}
