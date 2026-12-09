import { daysBetween } from '@/lib/calendarPending';
export const eventWhen = (today: string, fecha: string) => {
  const d = daysBetween(today, fecha);
  if (d === 0) return 'Hoy';
  if (d === 1) return 'Mañana';
  if (d > 1) return `En ${d} días`;
  return d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`;
};
export const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
