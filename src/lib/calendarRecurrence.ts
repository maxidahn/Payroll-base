export type Recurrencia = 'ninguna' | 'diaria' | 'semanal' | 'quincenal' | 'mensual' | 'semestral' | 'anual';

export const RECURRENCIA_LABELS: Record<Recurrencia, string> = {
  ninguna: 'Una sola vez',
  diaria: 'Diario',
  semanal: 'Cada semana',
  quincenal: 'Cada quincena',
  mensual: 'Cada mes',
  semestral: 'Cada 6 meses',
  anual: 'Cada año',
};

const parse = (s: string) => new Date(`${s}T12:00:00`);
const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

export function recurrenceSettings(ev: { recurrencia: string; recurrence_interval?: number | null }) {
  const interval = ev.recurrence_interval ?? 1;
  if (ev.recurrencia === 'quincenal') return { unit: 'semanal', interval: interval * 2 };
  if (ev.recurrencia === 'semestral') return { unit: 'mensual', interval: interval * 6 };
  return { unit: ev.recurrencia, interval };
}

export function recurrenceLabel(ev: { recurrencia: string; recurrence_interval?: number | null }) {
  const { unit, interval } = recurrenceSettings(ev);
  const units: Record<string, [string, string]> = { diaria: ['día', 'días'], semanal: ['semana', 'semanas'], mensual: ['mes', 'meses'], anual: ['año', 'años'] };
  const labels = units[unit];
  return labels ? `Cada ${interval} ${labels[interval === 1 ? 0 : 1]}` : 'Una sola vez';
}

/** Fechas (YYYY-MM-DD) en que ocurre un evento dentro de [desde, hasta]. */
export function occurrencesBetween(
  ev: { fecha: string; recurrencia: string; fecha_fin_recurrencia?: string | null; recurrence_interval?: number | null },
  desde: string,
  hasta: string,
): string[] {
  const start = parse(ev.fecha);
  const end = ev.fecha_fin_recurrencia && ev.fecha_fin_recurrencia < hasta ? ev.fecha_fin_recurrencia : hasta;
  const out: string[] = [];
  const push = (d: Date) => {
    const s = fmt(d);
    if (s >= desde && s <= end && s >= ev.fecha) out.push(s);
  };
  const { unit: r, interval } = recurrenceSettings(ev);
  if (!Number.isSafeInteger(interval) || interval < 1) return [];
  if (r === 'ninguna') { push(start); return out; }
  if (r === 'diaria' || r === 'semanal') {
    const step = (r === 'diaria' ? 1 : 7) * interval;
    const d = new Date(start);
    const dFrom = parse(desde);
    if (d < dFrom) {
      const diff = Math.floor((dFrom.getTime() - d.getTime()) / 86400000);
      d.setDate(d.getDate() + Math.floor(diff / step) * step);
    }
    while (fmt(d) <= end) { push(d); d.setDate(d.getDate() + step); }
    return out;
  }
  if (r !== 'mensual' && r !== 'anual') return [];
  const stepMonths = (r === 'mensual' ? 1 : 12) * interval;
  const day = start.getDate();
  let y = start.getFullYear();
  let m = start.getMonth();
  for (let i = 0; i < 2000; i++) {
    const d = new Date(y, m, Math.min(day, daysInMonth(y, m)), 12);
    if (fmt(d) > end) break;
    push(d);
    m += stepMonths;
    y += Math.floor(m / 12);
    m %= 12;
  }
  return out;
}
