export const HISTORY_PAGE_SIZE = 25;
export const HISTORY_SECTIONS = ['payroll', 'salary', 'vacations', 'liquidaciones', 'patronales'] as const;
export type HistorySection = typeof HISTORY_SECTIONS[number];

export function historySection(value: string | null): HistorySection {
  return HISTORY_SECTIONS.find(section => section === value) ?? 'payroll';
}

export function periodLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})-Q([12])$/.exec(period);
  if (!match) return period;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return period;
  const start = match[3] === '1' ? 1 : 16;
  const end = start === 1 ? 15 : new Date(year, month, 0, 12).getDate();
  const name = new Date(year, month - 1, start, 12).toLocaleDateString('es-MX', { month: 'long' });
  return `${start}–${end} de ${name} de ${year}`;
}

export function historyMoney(value: number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(value);
}

export function historyDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', year: 'numeric' });
}

// Fetch every batch, including the extra empty batch at exact multiples of the server limit.
export async function collectHistoryRows<T>(fetchBatch: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const result: T[] = [];
  const batchSize = 500;
  for (let from = 0; ; from += batchSize) {
    const { data, error } = await fetchBatch(from, from + batchSize - 1);
    if (error) throw error;
    const rows = data ?? [];
    result.push(...rows);
    if (rows.length < batchSize) return result;
  }
}
// Presentación de filas del historial (sin cálculo de nómina: solo suma lo ya guardado para mostrarlo).
export function salaryDiff(c: { salario_anterior: number; salario_nuevo: number; bono_puntualidad_anterior: number; bono_productividad_anterior: number; bono_puntualidad_nuevo: number; bono_productividad_nuevo: number }) {
  const totalAnterior = c.salario_anterior + (c.bono_puntualidad_anterior || 0) + (c.bono_productividad_anterior || 0);
  const totalNuevo = c.salario_nuevo + (c.bono_puntualidad_nuevo || 0) + (c.bono_productividad_nuevo || 0);
  return { totalAnterior, totalNuevo, diferencia: totalNuevo - totalAnterior };
}
export const estadoTone = (e: string) => e === 'aprobado' ? 'primary' as const : e === 'pendiente' ? 'warm' as const : e === 'rechazado' ? 'destructive' as const : 'muted' as const;
export const estadoLabel = (e: string) => e === 'aprobado' ? 'Aprobado' : e === 'pendiente' ? 'Pendiente' : e === 'rechazado' ? 'Rechazado' : e;
export const vacationStatus = (v: { estado: string; pagadas: boolean }) => v.estado === 'aprobado' ? `Aprobado · ${v.pagadas ? 'Pagadas' : 'Disfrutadas'}` : estadoLabel(v.estado);
const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
export const vacationRange = (v: { fecha_inicio: string; fecha_fin: string }) => `${shortDate(v.fecha_inicio)} – ${shortDate(v.fecha_fin)}`;
