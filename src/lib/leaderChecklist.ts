export type Frecuencia = 'diaria' | 'semanal' | 'quincenal' | 'mensual';

export const FRECUENCIA_LABELS: Record<Frecuencia, string> = {
  diaria: 'Diaria',
  semanal: 'Semanal',
  quincenal: 'Cada 2 semanas',
  mensual: 'Mensual',
};

/** Today's date (YYYY-MM-DD) in Mexico City. */
export const todayMx = (now: Date = new Date()) =>
  now.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });

const toUtc = (s: string) => new Date(`${s}T12:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
// Fixed Monday used to align every 2-week block.
const ANCHOR = toUtc('2026-01-05');

/** Start date of the current period for a frequency, given a YYYY-MM-DD day. */
export function periodStart(freq: Frecuencia, day: string): string {
  const d = toUtc(day);
  if (freq === 'diaria') return day;
  if (freq === 'mensual') return `${day.slice(0, 7)}-01`;
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (freq === 'semanal') return fmt(monday);
  const weeks = Math.round((monday.getTime() - ANCHOR.getTime()) / (7 * 86400000));
  const offset = ((weeks % 2) + 2) % 2;
  monday.setUTCDate(monday.getUTCDate() - offset * 7);
  return fmt(monday);
}
