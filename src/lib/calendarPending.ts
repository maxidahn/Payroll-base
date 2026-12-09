import { occurrencesBetween } from './calendarRecurrence';

export const todayMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

export const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string) =>
  Math.round((new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86400000);

type RecurringEvent = Parameters<typeof occurrencesBetween>[0] & { id: string };

export type EventStatus = 'pendiente' | 'coordinado' | 'realizado' | 'no_realizado';
export const STATUS_LABEL: Record<EventStatus, string> = { pendiente: 'Pendiente', coordinado: 'Coordinado', realizado: 'Realizado', no_realizado: 'No realizado' };
/** Realizado y No realizado cierran el evento; Pendiente y Coordinado siguen abiertos. */
export const isClosed = (s: EventStatus) => s === 'realizado' || s === 'no_realizado';

export type Occurrence<E> = { event: E; fecha: string; key: string; estado: EventStatus; done: boolean };

/**
 * Ocurrencias entre `today - lookbackDays` y `today + aheadDays`.
 * Las pasadas solo se incluyen si siguen pendientes; las futuras siempre.
 */
export function pendingOccurrences<E extends RecurringEvent>(
  events: E[],
  statuses: Map<string, EventStatus>,
  today: string,
  aheadDays: number,
  lookbackDays = 60,
): Occurrence<E>[] {
  const from = addDays(today, -lookbackDays);
  const to = addDays(today, aheadDays);
  const out: Occurrence<E>[] = [];
  for (const event of events) {
    for (const fecha of occurrencesBetween(event, from, to)) {
      const key = `${event.id}:${fecha}`;
      const estado = statuses.get(key) ?? 'pendiente';
      const done = isClosed(estado);
      if (fecha < today && done) continue;
      out.push({ event, fecha, key, estado, done });
    }
  }
  // Una sola ocurrencia abierta por evento: la próxima (hoy o futura) o, si no hay, la última vencida.
  const best = new Map<string, Occurrence<E>>();
  for (const o of out) {
    if (o.done) continue;
    const prev = best.get(o.event.id);
    if (!prev) { best.set(o.event.id, o); continue; }
    const oUp = o.fecha >= today, pUp = prev.fecha >= today;
    if (oUp && (!pUp || o.fecha < prev.fecha)) best.set(o.event.id, o);
    else if (!oUp && !pUp && o.fecha > prev.fecha) best.set(o.event.id, o);
  }
  const kept = new Set([...best.values()].map((o) => o.key));
  return out.filter((o) => o.done || kept.has(o.key)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
