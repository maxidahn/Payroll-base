export { readVacationHistory } from '../../supabase/functions/_shared/vacationHistory';

interface VacationListRow {
  id?: string;
  fecha_inicio: string;
  created_at?: string | null;
}

/** La lectura cronológica alimenta los saldos; la lista administrativa muestra primero lo más reciente. */
export const sortVacationsNewestFirst = <T extends VacationListRow>(rows: T[]): T[] =>
  [...rows].sort((a, b) =>
    b.fecha_inicio.localeCompare(a.fecha_inicio)
    || (b.created_at || '').localeCompare(a.created_at || '')
    || (b.id || '').localeCompare(a.id || '')
  );